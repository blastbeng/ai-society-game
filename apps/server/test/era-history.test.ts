import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store } from '../src/db';
import { createServer, type ServerContext } from '../src/app';
import {
  ERA_KINDS, ERA_SCAN_PAGE, buildEraHistory, eraEventView, eraHistoryOfStore, isEraKind,
  type EraHistory, type EraHistoryEvent,
} from '../src/era-history';

/**
 * The world's own eras (S7, issue #13): the chronicle folded into generations
 * with labels made only of the world's own counts.
 *
 * What is proven here: a new era opens the first minute a generation is born
 * (a child of a parent born into the world, then a child of that child), the
 * label counts only recorded lives, ideas, losses, returns, foundings and
 * partings, an idea is lost the minute its last living holder forgets it or
 * dies and never while somebody holds it, the same record folds to the same
 * document, the store is read in pages without being cut, and `/api/world/eras`
 * serves the document with provenance, a download name and the same access
 * rule as the chronicle. Nothing here is authored — no calendar, no age name.
 */

describe('the era history folds the chronicle into generations the world produced', () => {
  const events: EraHistoryEvent[] = [
    { id: 1, tick: 100, kind: 'birth', data: { bodyId: 'c1', motherId: 'm0', fatherId: 'f0' } },
    { id: 2, tick: 120, kind: 'technique', data: { state: 'invented', signature: 'sig-a', bodyId: 'b1' } },
    { id: 3, tick: 130, kind: 'death', data: { bodyId: 'x0', cause: 'cold' } },
    { id: 4, tick: 200, kind: 'birth', data: { bodyId: 'c2', motherId: 'c1', fatherId: null } },
    { id: 5, tick: 210, kind: 'technique', data: { state: 'learned', signature: 'sig-a', bodyId: 'b2' } },
    { id: 6, tick: 220, kind: 'technique', data: { state: 'forgotten', signature: 'sig-a', bodyId: 'b1' } },
    { id: 7, tick: 230, kind: 'death', data: { bodyId: 'b2', cause: 'hunger' } },
    { id: 8, tick: 300, kind: 'technique', data: { state: 'rediscovered', signature: 'sig-a', bodyId: 'b3' } },
    { id: 9, tick: 400, kind: 'technique', data: { state: 'forgotten', signature: 'sig-a', bodyId: 'b3' } },
    { id: 10, tick: 500, kind: 'technique', data: { state: 'invented', signature: 'sig-b', bodyId: 'b4' } },
    { id: 11, tick: 510, kind: 'technique', data: { state: 'adopted', bodyId: 'b4' } },
    { id: 12, tick: 600, kind: 'camp', data: { phase: 'taken', x: 1, y: 2 } },
    { id: 13, tick: 601, kind: 'camp', data: { phase: 'set-out', x: 1, y: 2 } },
    { id: 14, tick: 610, kind: 'people', data: { phase: 'split' } },
    { id: 15, tick: 700, kind: 'birth', data: { bodyId: 'c3', motherId: 'm0', fatherId: 'f1' } },
    { id: 16, tick: 800, kind: 'death', data: { bodyId: 'm0', cause: 'age' } },
    { id: 17, tick: 810, kind: 'rain', data: { temperature: 12 } },
  ];
  const meta = { world: 'w', seed: 7, tick: 900 };

  it('opens a new era when a generation is first born, and labels each era by the world counts of its span', () => {
    const history = buildEraHistory(events, meta);
    expect(history.format).toBe('ais-era-history/1');
    expect(history.provenance).toMatchObject({
      world: 'w', seed: 7, source: 'chronicle', tick: 900, firstTick: 100, lastTick: 800, minutes: 700,
    });
    expect(history.provenance.kinds).toEqual([...ERA_KINDS]);
    expect(history.deepestGeneration).toBe(2);
    expect(history.eras).toHaveLength(3);

    expect(history.eras[0]).toMatchObject({
      index: 1, since: 0, until: 100, minutes: 100, open: false,
      label: { generation: 0, births: 0, deaths: 0, ideas: 0, ideasLost: 0, ideasRediscovered: 0, placesFounded: 0, peoplesFounded: 0 },
    });
    expect(history.eras[1]).toMatchObject({
      index: 2, since: 100, until: 200, minutes: 100, open: false,
      label: { generation: 1, births: 1, deaths: 1, ideas: 1, ideasLost: 0, ideasRediscovered: 0, placesFounded: 0, peoplesFounded: 0 },
    });
    expect(history.eras[2]).toMatchObject({
      index: 3, since: 200, until: null, minutes: 700, open: true,
      label: { generation: 2, births: 2, deaths: 2, ideas: 1, ideasLost: 2, ideasRediscovered: 1, placesFounded: 1, peoplesFounded: 1 },
    });
    expect(history.totals).toEqual({
      births: 3, deaths: 3, ideas: 2, ideasLost: 2, ideasRediscovered: 1, placesFounded: 1, peoplesFounded: 1,
    });
    expect(JSON.stringify(buildEraHistory(events, meta))).toBe(JSON.stringify(history));
    expect(isEraKind('birth')).toBe(true);
    expect(isEraKind('rain')).toBe(false);
  });

  it('has one open era holding the founding band when nothing has been recorded yet', () => {
    const history = buildEraHistory([], { world: 'w', seed: 1, tick: 500 });
    expect(history.deepestGeneration).toBe(0);
    expect(history.eras).toHaveLength(1);
    expect(history.eras[0]).toMatchObject({
      index: 1, since: 0, until: null, minutes: 500, open: true,
      label: { generation: 0, births: 0, deaths: 0, ideas: 0, ideasLost: 0, ideasRediscovered: 0, placesFounded: 0, peoplesFounded: 0 },
    });
    expect(history.provenance.firstTick).toBeNull();
    expect(history.provenance.minutes).toBe(0);
  });

  it('reads the whole record from the store in pages, and folds the pages to the same document', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ais-era-history-'));
    const store = new Store(join(dir, 'world.db'), join(dir, 'missing-seed.json'));
    try {
      const world = 'era-history-test';
      const inserted: EraHistoryEvent[] = [];
      const add = (tick: number, kind: string, data: Record<string, unknown>): void => {
        const row = store.insertEvent(world, tick, kind, 0.5, data);
        inserted.push(eraEventView(row));
      };
      add(10, 'birth', { bodyId: 'c1', motherId: 'm0', fatherId: null });
      // More rows than one scan page, so the fold must walk the cursor.
      for (let i = 0; i < ERA_SCAN_PAGE + 1; i++) {
        add(20 + i, 'death', { bodyId: `x${i}`, cause: 'cold' });
      }
      // A kind outside the era fold is in the chronicle but never in its pages.
      add(600, 'rain', { temperature: 9 });

      expect(store.countEventsOfKinds(world, ERA_KINDS)).toBe(ERA_SCAN_PAGE + 2);
      const history = eraHistoryOfStore(store, { world, seed: 3, tick: 700 });
      const folded = buildEraHistory(inserted, { world, seed: 3, tick: 700 });
      expect(history).toEqual(folded);
      expect(history.eras).toHaveLength(2);
      expect(history.eras[0].label.births).toBe(0);
      expect(history.eras[1].label.births).toBe(1);
      expect(history.eras[1].label.deaths).toBe(ERA_SCAN_PAGE + 1);
      expect(history.provenance.firstTick).toBe(10);
      expect(history.provenance.lastTick).toBe(20 + ERA_SCAN_PAGE);
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

const OWNER = 'owner@example.com';
const MEMBER = 'member@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let memberCookie: string;

async function login(email: string): Promise<string> {
  const res = await server.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'default' } });
  const value = res.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  // Past the onboarding gate: the world's routes answer only to a session that
  // has chosen its own password.
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: value },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  return value;
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-era-history-api-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  cookie = await login(OWNER);
  memberCookie = await login(MEMBER);
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('GET /api/world/eras exports the eras with provenance', () => {
  it('serves the document, grows an era on the first birth of a generation, and names the download', async () => {
    const rt = server.runtimes.get('society')!;
    const before = await server.app.inject({ method: 'GET', url: '/api/world/eras', cookies: { ais_session: memberCookie } });
    expect(before.statusCode).toBe(200);
    const base = before.json() as EraHistory;
    expect(base.format).toBe('ais-era-history/1');
    expect(base.provenance).toMatchObject({ world: 'society', seed: rt.row.seed, source: 'chronicle' });
    expect(base.provenance.kinds).toEqual([...ERA_KINDS]);
    expect(base.eras.length).toBeGreaterThanOrEqual(1);
    expect(base.eras[0].label.generation).toBe(0);

    const at = Math.max(rt.row.tick, 1000);
    rt.row.tick = at + 600;
    server.store.insertEvent('society', at + 100, 'birth', 0.2, { bodyId: 'era-c1', motherId: 'era-m0', fatherId: null });
    server.store.insertEvent('society', at + 200, 'technique', 0.3, { state: 'invented', signature: 'era-sig', bodyId: 'era-b1' });
    server.store.insertEvent('society', at + 300, 'camp', 0.6, { phase: 'taken', x: 3, y: 4 });
    server.store.insertEvent('society', at + 400, 'birth', 0.2, { bodyId: 'era-c2', motherId: 'era-c1', fatherId: null });
    server.store.insertEvent('society', at + 500, 'people', 0.55, { phase: 'split' });

    const afterRes = await server.app.inject({ method: 'GET', url: '/api/world/eras', cookies: { ais_session: memberCookie } });
    expect(afterRes.statusCode).toBe(200);
    const after = afterRes.json() as EraHistory;
    expect(after.deepestGeneration).toBe(Math.max(base.deepestGeneration, 2));
    const first = after.eras[after.eras.length - 2];
    const second = after.eras[after.eras.length - 1];
    expect(first.label.generation).toBe(1);
    expect(first.label.births).toBe(1);
    expect(first.label.ideas).toBe(1);
    expect(first.label.placesFounded).toBe(1);
    expect(first.open).toBe(false);
    expect(second.label.generation).toBe(2);
    expect(second.label.births).toBe(1);
    expect(second.open).toBe(true);

    const anon = await server.app.inject({ method: 'GET', url: '/api/world/eras' });
    expect(anon.statusCode).toBe(401);

    const download = await server.app.inject({
      method: 'GET', url: '/api/world/eras?download=1', cookies: { ais_session: cookie },
    });
    expect(download.statusCode).toBe(200);
    const disposition = String(download.headers['content-disposition']);
    expect(disposition).toContain('attachment; filename="ais-eras-');
    expect(disposition).toContain(`${rt.row.seed}-${Math.round(rt.row.tick)}.json`);

    const a = await server.app.inject({ method: 'GET', url: '/api/world/eras', cookies: { ais_session: cookie } });
    const b = await server.app.inject({ method: 'GET', url: '/api/world/eras', cookies: { ais_session: cookie } });
    expect(a.json()).toEqual(b.json());
  });
});
