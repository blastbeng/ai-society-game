import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { applySavedWorld, journalTotal, type WorldRuntime } from '../src/sim';
import type { JournalEntry } from '../src/deliberate';

const OWNER = 'owner@example.com';
const NEW_PASSWORD = 'a-longer-secret-9137';

interface WillRow extends JournalEntry {
  seq: number;
}
interface WillAnswer {
  status: { journal: number };
  entries: WillRow[];
  page: { total: number; hasMore: boolean; cursor: number | null; limit: number; inMemory: number };
}

let server: ServerContext;
let dir: string;
let cookie = '';
let worldId = '';
let rt: WorldRuntime;

async function get(url: string): Promise<WillAnswer> {
  const res = await server.app.inject({ method: 'GET', url, cookies: { ais_session: cookie } });
  if (res.statusCode !== 200) throw new Error(`${url} → ${res.statusCode}`);
  return res.json() as WillAnswer;
}

/** The entry a deliberation leaves behind, with everything a replay needs. */
function entry(n: number): JournalEntry {
  return {
    tick: n * 10,
    bodyId: `b${n}`,
    kind: 'intention',
    model: null,
    latencyMs: 1,
    via: 'outcome',
    input: { n },
    answer: '',
    intention: null,
    accepted: false,
    reason: 'reflex',
  };
}

/**
 * The decision journal is a record, and a record is read page by page.
 *
 * What is proven here is the bug session 108 left declared and session 110
 * closed: the runtime keeps only the tail of the journal
 * (`WORLD.JOURNAL_TAIL_ENTRIES`) and the will panel used to read that window and
 * call it the history. A page is now a *view* of the `decision_journal` table —
 * bounded, cursor-exact, and answered by the record's own length — so the first
 * decision a world ever used stays reachable however old the world is.
 *
 * The live head is part of the page too: entries the world produced since the
 * last save are not rows yet, and a reader that only read the table would show a
 * stale journal for up to a save interval.
 */
describe('the decision journal is read in pages', () => {
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'ais-journal-'));
    server = await createServer({
      dbFile: join(dir, 'world.db'),
      appSecret: 'test-secret-value-0123456789',
      seedFile: join(dir, 'no-seed-file.json'),
      logger: false,
    });
    const login = await server.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email: OWNER, password: 'default' } });
    cookie = login.cookies.find((c) => c.name === 'ais_session')!.value;
    await server.app.inject({
      method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
      payload: { currentPassword: 'default', newPassword: NEW_PASSWORD },
    });
    worldId = (await (await server.app.inject({ method: 'GET', url: '/api/worlds', cookies: { ais_session: cookie } })).json() as {
      worlds: Array<{ id: string }>;
    }).worlds[0].id;
    rt = server.runtimes.get(worldId)!;
    expect(rt).toBeTruthy();
  });

  afterAll(async () => {
    await server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('walks the whole record, including the entries the runtime no longer holds', async () => {
    const base = journalTotal(rt);
    for (let i = 0; i < 300; i += 1) rt.sim.journal.push(entry(i));
    applySavedWorld(server.store, rt);

    // A save cuts the window back to the tail: the array is bounded, the table
    // is not. Everything below this point is proven reachable without the rows
    // ever being in memory at once.
    expect(rt.sim.journal.length).toBeLessThanOrEqual(WORLD.JOURNAL_TAIL_ENTRIES);
    expect(server.store.countJournal(worldId)).toBe(base + 300);
    expect(journalTotal(rt)).toBe(base + 300);

    const first = await get('/api/admin/will?limit=10');
    expect(first.entries.length).toBe(10);
    expect(first.entries.map((e) => e.seq)).toEqual(
      Array.from({ length: 10 }, (_, i) => base + 299 - i),
    );
    expect(first.page.total).toBe(base + 300);
    expect(first.page.hasMore).toBe(true);
    expect(first.page.cursor).toBe(base + 290);
    expect(first.page.inMemory).toBeLessThanOrEqual(WORLD.JOURNAL_TAIL_ENTRIES);

    // Walk back page by page with the cursor: every row once, in the record's
    // order, down to the first one a world ever wrote.
    const seen: number[] = [];
    let before: number | null = null;
    for (let guard = 0; guard < 100; guard += 1) {
      const page: WillAnswer = await get(`/api/admin/will?limit=10${before === null ? '' : `&before=${before}`}`);
      seen.push(...page.entries.map((e) => e.seq));
      if (!page.page.hasMore) break;
      before = page.page.cursor;
    }
    expect(seen).toEqual(Array.from({ length: base + 300 }, (_, i) => base + 299 - i));
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen[seen.length - 1]).toBe(0);
  });

  it('shows the decisions a live world produced since the last save', async () => {
    const base = journalTotal(rt);
    expect(base).toBeGreaterThanOrEqual(300);
    for (let i = 0; i < 3; i += 1) rt.sim.journal.push(entry(1000 + i));
    // Not saved: these are newer than any row, and only the live head can show them.
    const live = await get('/api/admin/will?limit=10');
    expect(live.entries.slice(0, 3).map((e) => e.seq)).toEqual([base + 2, base + 1, base]);
    expect(live.entries.length).toBe(10);
    expect(live.page.total).toBe(base + 3);
    expect(live.page.inMemory).toBe(rt.sim.journal.length);

    // The save writes them, and the record then answers the same history.
    applySavedWorld(server.store, rt);
    const saved = await get('/api/admin/will?limit=10');
    expect(saved.entries.slice(0, 3).map((e) => e.seq)).toEqual([base + 2, base + 1, base]);
    expect(saved.page.total).toBe(base + 3);
    expect(server.store.countJournal(worldId)).toBe(base + 3);
    expect(journalTotal(rt)).toBe(base + 3);
  });
});
