import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ServerContext } from '../src/app';

const OWNER = 'owner@example.com';
const NEW_PASSWORD = 'a-longer-secret-9137';

/** The page size the route answers by default, mirrored here so the test says
 *  what the reader gets and not what it hopes for. */
const PAGE = 10;

let server: ServerContext;
let dir: string;
let cookie = '';

async function get(url: string) {
  const res = await server.app.inject({ method: 'GET', url, cookies: { ais_session: cookie } });
  if (res.statusCode !== 200) throw new Error(`${url} → ${res.statusCode}`);
  return res.json() as {
    events: Array<{ id: number; tick: number; kind: string; severity: number; data: unknown }>;
    total: number;
    hasMore: boolean;
    filter: { kind: string };
  };
}

const ids = (page: { events: Array<{ id: number }> }): number[] => page.events.map((e) => e.id);

/**
 * The chronicle is a record, and a record is read page by page.
 *
 * What is proven here is that a page is a *view* and never a cut of the record:
 * the table keeps every row, the page is bounded, the cursor is exact (no row
 * appears twice, none is skipped), the filter is answered by the whole record
 * rather than by whatever the reader had already loaded, and the count beside the
 * list is the record's own length. A world that has lived for a year is readable
 * from its first page to its last one, and nothing on this path deletes, prunes
 * or renames a row.
 */

let worldId = '';

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-chronicle-'));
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

  // Thirty events of the engine's own kinds, in one order the reader walks back.
  const kinds = ['rain', 'birth', 'death'];
  for (let i = 0; i < 30; i += 1) {
    server.store.insertEvent(worldId, 60 + i, kinds[i % 3], 1, { n: i });
  }
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the record is read in pages', () => {
  it('answers a bounded page, the whole count, and says whether older rows exist', async () => {
    const whole = server.store.listEvents(worldId, 500);
    const page = await get(`/api/chronicle?limit=${PAGE}`);
    expect(page.events.length).toBe(PAGE);
    expect(ids(page)).toEqual(whole.slice(0, PAGE).map((e) => e.id));
    expect(page.total).toBe(whole.length);
    expect(page.hasMore).toBe(true);
  });

  it('walks back with the cursor without repeating or skipping a row', async () => {
    const whole = server.store.listEvents(worldId, 500);
    const p1 = await get(`/api/chronicle?limit=${PAGE}`);
    const p2 = await get(`/api/chronicle?limit=${PAGE}&before=${ids(p1)[p1.events.length - 1]}`);
    const p3 = await get(`/api/chronicle?limit=${PAGE}&before=${ids(p2)[p2.events.length - 1]}`);
    const walked = [...ids(p1), ...ids(p2), ...ids(p3)];
    expect(walked).toEqual(whole.slice(0, 30).map((e) => e.id));
    expect(new Set(walked).size).toBe(30);
    // The last page of the record says so: nothing older exists.
    expect(p3.hasMore).toBe(false);
    const beyond = await get(`/api/chronicle?limit=${PAGE}&before=${ids(p3)[p3.events.length - 1]}`);
    expect(beyond.events).toHaveLength(0);
    expect(beyond.hasMore).toBe(false);
    expect(beyond.total).toBe(whole.length);
  });

  it('answers a filter from the whole record, not from what was already loaded', async () => {
    const rain = server.store.listEvents(worldId, 500).filter((e) => e.kind === 'rain');
    expect(rain.length).toBe(10);
    const f1 = await get(`/api/chronicle?limit=${PAGE}&kind=rain`);
    expect(f1.events.map((e) => e.kind)).toEqual(new Array(10).fill('rain'));
    expect(f1.total).toBe(10);
    expect(f1.filter.kind).toBe('rain');
    expect(f1.hasMore).toBe(false);
    // Two smaller pages of the same filter are the same ten rows, in the same order.
    const half = await get(`/api/chronicle?limit=4&kind=rain`);
    const rest = await get(`/api/chronicle?limit=4&kind=rain&before=${ids(half)[half.events.length - 1]}`);
    expect([...ids(half), ...ids(rest)]).toEqual(rain.slice(0, 8).map((e) => e.id));
    // And the unfiltered question is still the whole record's length.
    const back = await get('/api/chronicle?limit=1');
    expect(back.total).toBe(server.store.listEvents(worldId, 500).length);
    expect(back.filter.kind).toBe('all');
  });

  it('deletes nothing on the way: a page is a view', async () => {
    const before = server.store.countEvents(worldId);
    await get(`/api/chronicle?limit=${PAGE}`);
    await get(`/api/chronicle?limit=${PAGE}&kind=birth`);
    await get(`/api/chronicle?limit=${PAGE}&before=5`);
    expect(server.store.countEvents(worldId)).toBe(before);
  });

  it('treats a cursor it cannot read as no cursor, and keeps the row shape', async () => {
    const whole = server.store.listEvents(worldId, 500);
    const page = await get(`/api/chronicle?limit=${PAGE}&before=not-a-number`);
    expect(ids(page)).toEqual(whole.slice(0, PAGE).map((e) => e.id));
    expect(Object.keys(page.events[0]).sort()).toEqual(['data', 'id', 'kind', 'severity', 'tick']);
  });
});
