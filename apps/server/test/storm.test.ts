import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WORLD, stormInBucket, stormsBorn, weatherAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stepRuntime, type WorldRuntime } from '../src/sim';

/**
 * A storm, raised by a hand and raised by the world.
 *
 * The mechanism is one: four perturbations of the air sharing a centre that the
 * wind carries (`front.ts`). What is checked here is the contract of the *act*
 * and of the world's own weather — the records are state and are in the digest,
 * the act is journaled and in the chronicle, a storm can be taken back whole,
 * the world raises storms with nobody playing, and the same seed raises the same
 * one at the same minute.
 */

const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let rt: WorldRuntime;
let spawn = { x: 0, y: 0 };
let seed = 0;

interface StateOut {
  world: { seed: number; spawn: { x: number; y: number }; tick: number };
  forcings?: Array<{ id: string; field: string; delta: number; system?: string; vx?: number; vy?: number }>;
  digest: string;
}

async function state(): Promise<StateOut> {
  const res = await server.app.inject({ method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie } });
  return res.json() as never;
}

function raise(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/storm', cookies: { ais_session: cookie }, payload,
  });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-storm-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
  });
  const login = await server.app.inject({
    method: 'POST', url: '/api/auth/login', payload: { email: OWNER, password: 'default' },
  });
  cookie = login.cookies.find((c) => c.name === 'ais_session')?.value ?? '';
  const changed = await server.app.inject({
    method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
    payload: { currentPassword: 'default', newPassword: PASSWORD },
  });
  expect(changed.statusCode).toBe(200);
  const st = await state();
  seed = st.world.seed;
  spawn = { x: st.world.spawn.x, y: st.world.spawn.y };
  rt = server.runtimes.get(st.world.id ?? 'society')!;
  expect(rt).toBeTruthy();
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('a storm is weather that travels, and the world keeps it', () => {
  it('raises one from a hand: four records, one system, in the state and in the chronicle', async () => {
    const before = await state();
    const res = await raise({ x: spawn.x, y: spawn.y, strength: 0.7, radiusTiles: 30, minutes: 180 });
    expect(res.statusCode).toBe(200);
    const out = res.json() as {
      storm: { id: string; driftTilesPerHour: number; radiusTiles: number };
      forcings: Array<{ id: string; field: string; system?: string }>;
      before: { precipitation: number; cloud: number };
      after: { precipitation: number; cloud: number };
    };
    expect(out.storm.id).toBeTruthy();
    // It travels: the air aloft carries it even when the surface is calm.
    expect(out.storm.driftTilesPerHour).toBeGreaterThan(0);
    expect(out.storm.driftTilesPerHour).toBeLessThanOrEqual(WORLD.STORM_DRIFT_MAX_TILES_H);
    expect(out.forcings).toHaveLength(4);
    expect(new Set(out.forcings.map((f) => f.field)).size).toBe(4);
    for (const f of out.forcings) expect(f.system).toBe(out.storm.id);
    // The act's own verifiable outcome: the air over the place is wetter.
    expect(out.after.precipitation).toBeGreaterThan(out.before.precipitation);
    expect(out.after.cloud).toBeGreaterThanOrEqual(out.before.cloud);

    const after = await state();
    const live = (after.forcings ?? []).filter((f) => f.system === out.storm.id);
    expect(live).toHaveLength(4);
    // The storm travels in the state, so a replay carries it the same way.
    expect(live.some((f) => (f.vx ?? 0) !== 0 || (f.vy ?? 0) !== 0)).toBe(true);
    expect(after.digest).not.toBe(before.digest);

    // The act is a WorldAction with its outcome, and the chronicle has the system.
    const acts = server.store.listWorldActions(rt.row.id, 20);
    const act = acts.find((a) => a.kind === 'storm');
    expect(act).toBeTruthy();
    const events = server.store.listEventsOfKind(rt.row.id, 'storm', 5);
    const formed = events.map((e) => JSON.parse(e.data) as { state?: string; by?: string })
      .find((d) => d.state === 'formed');
    expect(formed).toBeTruthy();
    expect(formed!.by).toBeTruthy();
  });

  it('changes the air the model reads, and only where the storm stands', async () => {
    const st = await state();
    const live = st.forcings ?? [];
    expect(live.length).toBeGreaterThanOrEqual(4);
    const centre = rt.sim.forcings.find((f) => f.field === 'wind')!;
    const tick = rt.row.tick + 1;
    const calm = weatherAt(seed, tick, centre.x, centre.y);
    const under = weatherAt(seed, tick, centre.x, centre.y, undefined, rt.sim.forcings);
    expect(under.windSpeed).toBeGreaterThan(calm.windSpeed);
    // Far outside its radius the air is the planet's again.
    const far = weatherAt(seed, tick, centre.x + 400, centre.y + 400, undefined, rt.sim.forcings);
    const farAlone = weatherAt(seed, tick, centre.x + 400, centre.y + 400);
    expect(far.windSpeed).toBeCloseTo(farAlone.windSpeed, 6);
  });

  it('refuses numbers the hand may not give, and says which', async () => {
    const strong = await raise({ x: spawn.x, y: spawn.y, strength: 4 });
    expect(strong.statusCode).toBe(400);
    expect((strong.json() as { error: string }).error).toBe('STORM_STRENGTH');

    const wide = await raise({ x: spawn.x, y: spawn.y, radiusTiles: 5_000 });
    expect(wide.statusCode).toBe(400);
    expect((wide.json() as { error: string }).error).toBe('STORM_RADIUS');

    const short = await raise({ x: spawn.x, y: spawn.y, minutes: 5 });
    expect(short.statusCode).toBe(400);
    expect((short.json() as { error: string }).error).toBe('STORM_DURATION');

    const far = await raise({ x: spawn.x + 50_000, y: spawn.y, strength: 0.5 });
    expect(far.statusCode).toBe(400);
    expect((far.json() as { error: string }).error).toBe('STORM_TOO_FAR');
  });

  it('takes a storm back whole: the four fields go together', async () => {
    const st = await state();
    const system = (st.forcings ?? []).find((f) => f.system)?.system;
    expect(system).toBeTruthy();
    const res = await server.app.inject({
      method: 'DELETE', url: `/api/world/force/${encodeURIComponent(system!)}`, cookies: { ais_session: cookie },
    });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { removed: number }).removed).toBe(4);
    const after = await state();
    expect((after.forcings ?? []).some((f) => f.system === system)).toBe(false);
    const acts = server.store.listWorldActions(rt.row.id, 30);
    expect(acts.some((a) => a.kind === 'unforce')).toBe(true);
  });

  it('raises its own, on the minute it crosses into the bucket, with nobody acting', async () => {
    const already = new Set(rt.sim.forcings.map((f) => f.system).filter(Boolean));
    const storms = stormsBorn(seed, rt.row.tick, rt.row.tick + 40 * 1440, spawn)
      .filter((s) => !already.has(s.id));
    expect(storms.length).toBeGreaterThan(0);
    const next = storms[0];
    // The world decides on the crossing, and the crossing is a pure function of
    // the seed: standing one tick before it is standing in the same world.
    const bucket = Math.round(next.from / WORLD.STORM_BUCKET_MINUTES);
    expect(stormInBucket(seed, bucket, spawn)?.id).toBe(next.id);
    rt.row.tick = next.from - 0.01;
    const events = stepRuntime(rt);
    const born = events.find((e) => e.kind === 'storm');
    expect(born).toBeTruthy();
    expect((born!.data as { state?: string }).state).toBe('formed');
    expect((born!.data as { by?: string }).by).toBe('world');
    const live = rt.sim.forcings.filter((f) => f.system === next.id);
    expect(live).toHaveLength(4);
    // Nothing of the hand is in it: the world raised this one on its own.
    const acts = server.store.listWorldActions(rt.row.id, 40);
    expect(acts.some((a) => a.kind === 'storm' && (a.params as { system?: string }).system === next.id)).toBe(false);
  });

  it('sends the air in force with the tick, so a storm the world raised reaches the screen', async () => {
    // The screen used to learn about perturbations only from the act that placed
    // them: a storm the world raised itself — and every expiry — never arrived.
    // The tick frame carries them now, and this is the check.
    // The server's own ticker is what broadcasts: started here as the deployed
    // process starts it, and stopped again when the frame has been read.
    const stop = server.startTicker();
    const ws = await server.app.injectWS('/ws', { headers: { cookie: `ais_session=${cookie}` } });
    const frame = await new Promise<{ type?: string; forcings?: unknown[] }>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no tick frame in 10 s')), 10_000);
      ws.on('message', (raw: Buffer | string) => {
        const m = JSON.parse(String(raw)) as { type?: string; forcings?: unknown[] };
        if (m.type !== 'tick') return;
        clearTimeout(timer);
        resolve(m);
      });
    });
    expect(Array.isArray(frame.forcings)).toBe(true);
    ws.close();
    stop();
  });

  it('does not raise the same storm twice when the clock crosses the same hour', () => {
    const storms = stormsBorn(seed, 0, 40 * 1440, spawn);
    expect(storms.length).toBeGreaterThan(0);
    const first = storms[0];
    rt.row.tick = first.from - 0.01;
    stepRuntime(rt);
    const ids = rt.sim.forcings.filter((f) => f.system === first.id).length;
    expect(ids).toBe(4);
    // One more step inside the same bucket: nothing is born again.
    rt.row.tick = first.from + 0.01;
    stepRuntime(rt);
    expect(rt.sim.forcings.filter((f) => f.system === first.id).length).toBe(ids);
  });
});
