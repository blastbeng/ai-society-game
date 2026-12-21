import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Store } from '../src/db';
import { createServer, type ServerContext } from '../src/app';
import {
  CLIMATE_KINDS, buildClimateHistory, climateEventView, climateHistoryOfStore, isClimateKind,
  type ClimateHistory, type ClimateHistoryEvent,
} from '../src/climate-history';

/**
 * The world's climate history (S7, issue #13): the chronicle's climate events
 * folded into one exportable, comparable document.
 *
 * What is proven here is the shape and the boundary: every climate kind is
 * counted, only numeric readings enter the metrics, the identical events always
 * produce the identical document (`ais-climate-history/1`), the store pages the
 * record by cursor without ever cutting it, and `/api/world/climate` serves the
 * summary beside one page with provenance, a `?kind=` filter, a download name
 * and the same access rule as the chronicle. Nothing here is authored.
 */

describe('the climate history folds the chronicle into one comparable export', () => {
  it('counts every climate kind, reads only numeric readings, and keeps the provenance', () => {
    const events: ClimateHistoryEvent[] = [
      { id: 1, tick: 10, kind: 'rain', severity: 0.2, data: { temperature: 12, precipitation: 4.5, windSpeed: 3.2 } },
      { id: 2, tick: 20, kind: 'drought', severity: 0.4, data: { temperature: 18.5, soil: 0.1 } },
      { id: 3, tick: 30, kind: 'storm', severity: 0.7, data: { state: 'formed', strength: 0.7 } },
      { id: 4, tick: 40, kind: 'climate', severity: 0.1, data: { field: 'temperature', delta: 2, before: { temperature: 99 } } },
      // A row outside the climate kinds is ignored even if a caller hands it in.
      { id: 5, tick: 50, kind: 'birth' as unknown as ClimateHistoryEvent['kind'], severity: 0.5, data: { temperature: 100 } },
    ];
    const meta = { world: 'w', seed: 1234, tick: 60 };
    const history = buildClimateHistory(events, meta);
    expect(history.format).toBe('ais-climate-history/1');
    expect(history.provenance).toMatchObject({
      world: 'w', seed: 1234, source: 'chronicle', tick: 60, firstTick: 10, lastTick: 40, minutes: 30,
    });
    expect(history.provenance.kinds).toEqual([...CLIMATE_KINDS]);
    expect(history.total).toBe(4);
    expect(history.counts.rain).toBe(1);
    expect(history.counts.drought).toBe(1);
    expect(history.counts.storm).toBe(1);
    expect(history.counts.climate).toBe(1);
    expect(history.counts.flood).toBe(0);
    expect(history.metrics.temperatureC).toEqual({ min: 12, max: 18.5, mean: 15.25, samples: 2 });
    expect(history.metrics.precipitationMmH).toEqual({ min: 4.5, max: 4.5, mean: 4.5, samples: 1 });
    expect(history.metrics.windMs).toEqual({ min: 3.2, max: 3.2, mean: 3.2, samples: 1 });
    expect(JSON.stringify(buildClimateHistory(events, meta))).toBe(JSON.stringify(history));
    expect(isClimateKind('drought')).toBe(true);
    expect(isClimateKind('birth')).toBe(false);
  });

  it('reads the whole record from the store in pages, and the store page walks it with a cursor', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ais-climate-history-'));
    const store = new Store(join(dir, 'world.db'), join(dir, 'missing-seed.json'));
    try {
      const world = 'climate-history-test';
      const data: Array<[number, string, number, Record<string, unknown>]> = [
        [10, 'rain', 0.2, { temperature: 12, precipitation: 5, windSpeed: 4 }],
        [20, 'rain', 0.3, { temperature: 14, precipitation: 7, windSpeed: 2 }],
        [30, 'drought', 0.4, { temperature: 21, soil: 0.1 }],
        [40, 'birth', 0.5, { temperature: 999 }],
        [50, 'storm', 0.8, { state: 'formed', windSpeed: 11 }],
      ];
      for (const [tick, kind, severity, payload] of data) store.insertEvent(world, tick, kind, severity, payload);

      expect(store.countEventsOfKinds(world, CLIMATE_KINDS)).toBe(4);
      expect(store.countEventsOfKinds(world, ['rain'])).toBe(2);
      const first = store.pageEventsOfKinds(world, CLIMATE_KINDS, { limit: 2 });
      expect(first.map((e) => e.kind)).toEqual(['storm', 'drought']);
      const cursor = first[first.length - 1].id;
      expect(store.countEventsOfKindsOlder(world, CLIMATE_KINDS, cursor)).toBe(2);
      const second = store.pageEventsOfKinds(world, CLIMATE_KINDS, { before: cursor, limit: 2 });
      expect(second.map((e) => e.kind)).toEqual(['rain', 'rain']);
      expect(store.countEventsOfKindsOlder(world, CLIMATE_KINDS, second[second.length - 1].id)).toBe(0);

      const history = climateHistoryOfStore(store, { world, seed: 99, tick: 60 });
      const folded = buildClimateHistory([...second, ...first].map(climateEventView), { world, seed: 99, tick: 60 });
      expect(history).toEqual(folded);
      expect(history.total).toBe(4);
      expect((history.counts as Record<string, number>).birth).toBeUndefined();
      expect(history.metrics.temperatureC).toEqual({ min: 12, max: 21, mean: 15.667, samples: 3 });
      expect(history.metrics.precipitationMmH).toEqual({ min: 5, max: 7, mean: 6, samples: 2 });
      expect(history.metrics.windMs).toEqual({ min: 2, max: 11, mean: 5.667, samples: 3 });
    } finally {
      store.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

const OWNER = 'owner@example.com';
const MEMBER = 'member@example.com';
const PASSWORD = 'a-longer-secret-9137';

interface ClimateHistoryOut extends ClimateHistory {
  events: Array<{ id: number; tick: number; kind: string; severity: number; data: unknown }>;
  page: { total: number; limit: number; cursor: number | null; hasMore: boolean; filter: string };
}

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
  dir = mkdtempSync(join(tmpdir(), 'ais-climate-history-api-'));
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

describe('GET /api/world/climate exports the history with provenance', () => {
  it('serves the whole-record summary beside one page of the record', async () => {
    const rt = server.runtimes.get('society')!;
    const baseRes = await server.app.inject({ method: 'GET', url: '/api/world/climate', cookies: { ais_session: memberCookie } });
    expect(baseRes.statusCode).toBe(200);
    const base = baseRes.json() as ClimateHistoryOut;
    expect(base.format).toBe('ais-climate-history/1');
    expect(base.provenance.world).toBe('society');
    expect(base.provenance.seed).toBe(rt.row.seed);
    expect(base.provenance.source).toBe('chronicle');
    expect(base.provenance.kinds).toEqual([...CLIMATE_KINDS]);

    const inserted = [
      server.store.insertEvent('society', 9000, 'drought', 0.4, { soil: 0.08, temperature: 30 }),
      server.store.insertEvent('society', 9010, 'flood', 0.5, { precipitation: 18, windSpeed: 9 }),
      server.store.insertEvent('society', 9020, 'storm', 0.9, { state: 'formed', windSpeed: 15 }),
      server.store.insertEvent('society', 9030, 'rain', 0.2, { temperature: 100, precipitation: 4, windSpeed: 3 }),
      server.store.insertEvent('society', 9040, 'birth', 0.5, { temperature: -100 }),
    ];
    const afterRes = await server.app.inject({ method: 'GET', url: '/api/world/climate?limit=2', cookies: { ais_session: memberCookie } });
    expect(afterRes.statusCode).toBe(200);
    const after = afterRes.json() as ClimateHistoryOut;
    expect(after.total).toBe(base.total + 4);
    expect(after.counts.drought).toBe(base.counts.drought + 1);
    expect(after.counts.flood).toBe(base.counts.flood + 1);
    expect(after.counts.storm).toBe(base.counts.storm + 1);
    expect(after.counts.rain).toBe(base.counts.rain + 1);
    expect(after.counts.climate).toBe(base.counts.climate);
    expect(after.metrics.temperatureC.samples).toBe(base.metrics.temperatureC.samples + 2);
    expect(after.metrics.precipitationMmH.samples).toBe(base.metrics.precipitationMmH.samples + 2);
    expect(after.metrics.windMs.samples).toBe(base.metrics.windMs.samples + 3);
    expect(after.metrics.temperatureC.max).toBeGreaterThanOrEqual(100);
    expect(after.metrics.temperatureC.min).not.toBe(-100);
    // Newest first: the birth is not a climate kind, so the rain it was followed
    // by is the first event of the page, with its data parsed as an object.
    expect(after.events[0]).toMatchObject({ id: inserted[3].id, tick: 9030, kind: 'rain', severity: 0.2 });
    expect((after.events[0].data as { temperature: number }).temperature).toBe(100);
    expect(after.page).toMatchObject({ limit: 2, cursor: after.events[1].id, hasMore: true, filter: 'all' });
    expect(after.page.total).toBe(after.total);
  });

  it('pages by the chronicle cursor, filters one kind, refuses a non-climate kind and names the export', async () => {
    const rt = server.runtimes.get('society')!;
    for (let i = 0; i < 5; i++) {
      server.store.insertEvent('society', 9100 + i * 10, 'drought', 0.4, { soil: 0.05, temperature: 33 });
    }
    const firstRes = await server.app.inject({
      method: 'GET', url: '/api/world/climate?kind=drought&limit=3', cookies: { ais_session: cookie },
    });
    expect(firstRes.statusCode).toBe(200);
    const first = firstRes.json() as ClimateHistoryOut;
    expect(first.events).toHaveLength(3);
    expect(first.events.every((e) => e.kind === 'drought')).toBe(true);
    expect(first.page).toMatchObject({ filter: 'drought', limit: 3, hasMore: true });
    expect(first.page.total).toBe(server.store.countEventsOfKinds('society', ['drought']));
    expect(first.page.cursor).toBe(first.events[2].id);

    const nextRes = await server.app.inject({
      method: 'GET',
      url: `/api/world/climate?kind=drought&limit=3&before=${first.page.cursor}`,
      cookies: { ais_session: cookie },
    });
    expect(nextRes.statusCode).toBe(200);
    const next = nextRes.json() as ClimateHistoryOut;
    expect(next.events.length).toBeGreaterThan(0);
    const seen = new Set(first.events.map((e) => e.id));
    expect(next.events.every((e) => !seen.has(e.id))).toBe(true);
    expect(next.events.every((e) => e.id < (first.page.cursor ?? 0))).toBe(true);
    // The summary always covers the whole record, not the kind the page asked for.
    expect(next.total).toBe(first.total);

    const invalid = await server.app.inject({
      method: 'GET', url: '/api/world/climate?kind=birth', cookies: { ais_session: cookie },
    });
    expect(invalid.statusCode).toBe(400);
    expect((invalid.json() as { error: string }).error).toBe('INVALID_KIND');

    const anon = await server.app.inject({ method: 'GET', url: '/api/world/climate' });
    expect(anon.statusCode).toBe(401);

    const download = await server.app.inject({
      method: 'GET', url: '/api/world/climate?download=1', cookies: { ais_session: cookie },
    });
    expect(download.statusCode).toBe(200);
    expect(String(download.headers['content-disposition'])).toContain('attachment; filename="ais-climate-');
    expect(String(download.headers['content-disposition'])).toContain(`${rt.row.seed}-${Math.round(rt.row.tick)}.json`);

    const a = await server.app.inject({ method: 'GET', url: '/api/world/climate', cookies: { ais_session: cookie } });
    const b = await server.app.inject({ method: 'GET', url: '/api/world/climate', cookies: { ais_session: cookie } });
    expect(a.json()).toEqual(b.json());
  });
});
