import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { weatherAt, weatherCategory } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';

const OWNER = 'owner@example.com';
const MEMBER = 'member@example.com';
const NEW_PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;

async function login(email: string, password: string): Promise<{ status: number; cookie?: string; body: any }> {
  const res = await server.app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password } });
  const cookie = res.cookies.find((c) => c.name === 'ais_session');
  return { status: res.statusCode, cookie: cookie?.value, body: res.json() };
}

async function get(url: string, cookie?: string) {
  return server.app.inject({ method: 'GET', url, cookies: cookie ? { ais_session: cookie } : {} });
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-api-'));
  server = await createServer({
    dbFile: join(dir, 'world.db'),
    appSecret: 'test-secret-value-0123456789',
    seedFile: join(dir, 'no-seed-file.json'),
    logger: false,
    // The default deployment: no gateway, so nothing in the suite can reach a
    // network even on a machine whose environment enables one.
    mcp: null,
  });
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the naked planet is served', () => {
  it('answers health and status without authentication', async () => {
    const health = await get('/api/health');
    expect(health.statusCode).toBe(200);
    expect(health.json().ok).toBe(true);
    const status = await get('/api/status');
    expect(status.statusCode).toBe(200);
    const body = status.json();
    expect(body.world.id).toBe('society');
    expect(typeof body.weather.category).toBe('string');
    expect(body.digest).toMatch(/^[0-9a-f]{16}$/);
    // The optional exit is off, and says so: no client, no queue, no network.
    expect(body.mcp.enabled).toBe(false);
    expect(body.alerts).toBeNull();
  });

  it('publishes the spawn so the first frame can be drawn before login', async () => {
    const world = await get('/api/public/world');
    expect(world.statusCode).toBe(200);
    const body = world.json();
    expect(rootKeys(body)).toContain('spawn');
    expect(['grassland', 'meadow', 'forest']).toContain(body.spawn.biome);
    expect(body.seed).toBeTypeOf('number');
  });

  it('protects every other route', async () => {
    for (const url of ['/api/world/state', '/api/worlds', '/api/chronicle', '/api/world/snapshot']) {
      const res = await get(url);
      expect(res.statusCode, url).toBe(401);
    }
  });
});

function rootKeys(body: Record<string, unknown>): string[] {
  return Object.keys(body);
}

describe('the two seed accounts, and first-login onboarding', () => {
  it('rejects a wrong password', async () => {
    const res = await login(OWNER, 'not-the-password');
    expect(res.status).toBe(401);
    expect(res.cookie).toBeUndefined();
  });

  it('accepts both historical accounts and forces onboarding', async () => {
    for (const email of [OWNER, MEMBER]) {
      const res = await login(email, 'default');
      expect(res.status, email).toBe(200);
      expect(res.cookie).toBeTruthy();
      expect(res.body.mustChangePassword).toBe(true);
      expect(res.body.user.email).toBe(email);
    }
    const owner = await login(OWNER, 'default');
    expect(owner.body.user.role).toBe('admin');
    // The seed account's display name is configuration too: with nothing named
    // in the environment, bootstrap uses the documented placeholder.
    expect(owner.body.user.displayName).toBe('owner');
    const member = await login(MEMBER, 'default');
    expect(member.body.user.role).toBe('user');
  });

  it('serves only the onboarding routes until the password is changed', async () => {
    const { cookie } = await login(OWNER, 'default');
    const blocked = await get('/api/world/state', cookie);
    expect(blocked.statusCode).toBe(428);
    expect(blocked.json().code).toBe('ONBOARDING_REQUIRED');
    const me = await get('/api/auth/me', cookie);
    expect(me.statusCode).toBe(200);
    expect(me.json().mustChangePassword).toBe(true);
  });

  it('refuses a temporary or email password and accepts a compliant one', async () => {
    const { cookie } = await login(OWNER, 'default');
    for (const bad of ['default', 'short1', OWNER]) {
      const res = await server.app.inject({
        method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
        payload: { currentPassword: 'default', newPassword: bad },
      });
      expect(res.statusCode, bad).toBe(400);
    }
    const ok = await server.app.inject({
      method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
      payload: { currentPassword: 'default', newPassword: NEW_PASSWORD },
    });
    expect(ok.statusCode).toBe(200);
    const after = await get('/api/world/state', cookie);
    expect(after.statusCode).toBe(200);
    expect(after.json().world.id).toBe('society');
  });

  it('lets the second account in after its own onboarding, on the same world', async () => {
    const { cookie } = await login(MEMBER, 'default');
    const res = await server.app.inject({
      method: 'POST', url: '/api/auth/password', cookies: { ais_session: cookie },
      payload: { currentPassword: 'default', newPassword: 'giulio-secret-4402' },
    });
    expect(res.statusCode).toBe(200);
    const worlds = await get('/api/worlds', cookie);
    expect(worlds.statusCode).toBe(200);
    expect(worlds.json().worlds.map((w: { id: string }) => w.id)).toContain('society');
  });

  it('never returns a password hash', async () => {
    const res = await login(OWNER, NEW_PASSWORD);
    const raw = JSON.stringify(res.body);
    expect(raw).not.toMatch(/scrypt\$/);
    expect(raw).not.toMatch(/password_hash|totp_secret|recovery/i);
  });
});

describe('registration and world creation are switched off, as decided', () => {
  it('refuses new users', async () => {
    const res = await server.app.inject({ method: 'POST', url: '/api/auth/register', payload: { email: 'x@y.z', password: 'abcdef1234' } });
    expect([403, 404]).toContain(res.statusCode);
  });

  it('refuses new worlds, but a reset is a new world under the same name', async () => {
    const { cookie } = await login(OWNER, NEW_PASSWORD);
    const create = await server.app.inject({ method: 'POST', url: '/api/worlds', cookies: { ais_session: cookie }, payload: {} });
    expect(create.statusCode).toBe(403);

    const before = (await get('/api/world/state', cookie)).json();
    const reset = async (payload: unknown) =>
      server.app.inject({ method: 'POST', url: '/api/world/reset', cookies: { ais_session: cookie }, payload });

    // No seed asked for: the server draws one, and the world it returns is a
    // different world — other seed, other spawn, clock at its first tick.
    const drawn = await reset({});
    expect(drawn.statusCode).toBe(200);
    const fresh = drawn.json();
    expect(fresh.tick).toBe(0);
    expect(fresh.speed).toBe(1);
    expect(fresh.paused).toBe(false);
    expect(fresh.seed).not.toBe(before.world.seed);
    expect(fresh.spawn).toBeTruthy();
    const afterDrawn = (await get('/api/world/state', cookie)).json();
    expect(afterDrawn.bodies.length).toBeGreaterThan(0);
    expect(afterDrawn.digest).not.toBe(before.digest);
    // The date is reset with the world: a world that has lived nothing reads
    // year 1, day 1, six in the morning — the calendar of this world, not the
    // planet's orbital day, which is what the season and the sun read (and
    // which keeps the world starting in summer).
    expect(afterDrawn.clock.year).toBe(1);
    expect(afterDrawn.clock.dayOfYear).toBe(1);
    expect(afterDrawn.clock.orbitalDay).toBeGreaterThan(1);
    expect(afterDrawn.clock.hour).toBe(6);
    expect(afterDrawn.clock.season).toBe('summer');

    // A seed the administrator asks for is the seed that is used, and the same
    // seed is the same world: same spawn, same band, same digest. This is what
    // makes a reset reproducible instead of a dice roll.
    const chosen = 424242;
    const one = await reset({ seed: chosen });
    expect(one.json().seed).toBe(chosen);
    const stateOne = (await get('/api/world/state', cookie)).json();
    const two = await reset({ seed: chosen });
    expect(two.json().seed).toBe(chosen);
    const stateTwo = (await get('/api/world/state', cookie)).json();
    expect(stateTwo.digest).toBe(stateOne.digest);
    expect(stateTwo.world.spawn).toEqual(stateOne.world.spawn);

    // A seed typed as text is a seed (a form sends text), and one this build
    // cannot take is refused instead of being silently replaced.
    const text = await reset({ seed: '77' });
    expect(text.statusCode).toBe(200);
    expect(text.json().seed).toBe(77);
    const bad = await reset({ seed: 'not-a-seed' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toBe('INVALID_SEED');
    const huge = await reset({ seed: 2 ** 33 });
    expect(huge.statusCode).toBe(400);
  });
});

describe('the pace of time belongs to an administrator, not to a viewer', () => {
  it('refuses pause and speed from an account that is not an administrator', async () => {
    const member = await login(MEMBER, 'giulio-secret-4402');
    expect(member.status).toBe(200);
    const before = await get('/api/world/state', member.cookie);
    expect(before.statusCode).toBe(200);
    const speed = before.json().world.speed;
    const paused = before.json().world.paused;

    const res = await server.app.inject({
      method: 'POST', url: '/api/world/speed', cookies: { ais_session: member.cookie },
      payload: { speed: 4, paused: true },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('ADMIN_ONLY');

    // Refused means unchanged: the world kept the pace it had.
    const after = await get('/api/world/state', member.cookie);
    expect(after.json().world.speed).toBe(speed);
    expect(after.json().world.paused).toBe(paused);
  });

  it('lets an administrator pause and then resume', async () => {
    const owner = await login(OWNER, NEW_PASSWORD);
    const paused = await server.app.inject({
      method: 'POST', url: '/api/world/speed', cookies: { ais_session: owner.cookie },
      payload: { speed: 1, paused: true },
    });
    expect(paused.statusCode).toBe(200);
    expect(paused.json().paused).toBe(true);
    const resumed = await server.app.inject({
      method: 'POST', url: '/api/world/speed', cookies: { ais_session: owner.cookie },
      payload: { speed: 1, paused: false },
    });
    expect(resumed.statusCode).toBe(200);
    expect(resumed.json().paused).toBe(false);
  });

  it('keeps 512× and answers 1024× with the fastest rung the band can live', async () => {
    const owner = await login(OWNER, NEW_PASSWORD);
    const at512 = await server.app.inject({
      method: 'POST', url: '/api/world/speed', cookies: { ais_session: owner.cookie },
      payload: { speed: 512, paused: false },
    });
    expect(at512.statusCode).toBe(200);
    expect(at512.json().speed).toBe(512);
    // 1024× asks for 25.6 simulated minutes in one tick and the band may live
    // 16: the answer is the fastest rung it can keep, never a silent lie.
    const tooFast = await server.app.inject({
      method: 'POST', url: '/api/world/speed', cookies: { ais_session: owner.cookie },
      payload: { speed: 1024, paused: false },
    });
    expect(tooFast.statusCode).toBe(200);
    expect(tooFast.json().speed).toBe(512);
    // Leave the shared world at real time so later tests read it as they expect.
    await server.app.inject({
      method: 'POST', url: '/api/world/speed', cookies: { ais_session: owner.cookie },
      payload: { speed: 1, paused: false },
    });
  });
});

describe('the status endpoint reads the world as it is, not the row of the last save (session 151)', () => {
  it('answers with the clock, the pace and the weather of the minute the world is living', async () => {
    const rt = server.runtimes.get('society')!;
    const saved = server.store.getInitialWorld()!;
    const liveTick = rt.row.tick;
    const wasPaused = rt.row.paused;
    // The world lives between two saves: the runtime's clock moves, the row that
    // `getInitialWorld()` answers stands still until the next cadence writes it.
    // A deploy gate and an idle run read this endpoint, so it must answer the
    // living world — session 150 measured it frozen for 24 s and then jumping.
    const moved = liveTick + 10;
    rt.row.tick = moved;
    rt.row.paused = 1;
    try {
      const body = (await get('/api/status')).json() as {
        world: { tick: number; paused: boolean; speed: number };
        weather: { category: string; temperature: number; precipitation: number };
      };
      expect(body.world.tick).toBe(moved);
      expect(body.world.tick).toBeGreaterThan(saved.tick);
      expect(body.world.paused).toBe(true);
      // And the sky it reports is the sky of that minute, from the one function
      // the header, the shadows and the map read — not a second weather.
      const weather = weatherAt(rt.row.seed, moved, rt.spawn.x, rt.spawn.y, rt.spawn.height);
      expect(body.weather.category).toBe(weatherCategory(weather));
      expect(body.weather.temperature).toBe(Math.round(weather.temperature * 10) / 10);
      expect(body.weather.precipitation).toBe(Math.round(weather.precipitation * 100) / 100);
    } finally {
      rt.row.tick = liveTick;
      rt.row.paused = wasPaused;
    }
  });

  it('renames a world without rewinding its clock to the last save', async () => {
    const { cookie } = await login(OWNER, NEW_PASSWORD);
    const rt = server.runtimes.get('society')!;
    const liveTick = rt.row.tick;
    rt.row.tick = liveTick + 42;
    try {
      const res = await server.app.inject({
        method: 'POST', url: '/api/world/rename', cookies: { ais_session: cookie }, payload: { name: 'a name' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe('a name');
      // The answer, the runtime and therefore the next tick all keep the minute
      // the world had reached: the row on disk is the last save, and reading it
      // back here would have made the band live those minutes again.
      expect(res.json().tick).toBe(liveTick + 42);
      expect(rt.row.tick).toBe(liveTick + 42);
      // Put the world's own name back, so the file leaves the store as it found it.
      const back = await server.app.inject({
        method: 'POST', url: '/api/world/rename', cookies: { ais_session: cookie }, payload: { name: 'society' },
      });
      expect(back.statusCode).toBe(200);
    } finally {
      rt.row.tick = liveTick;
    }
  });
});

describe('a world that answers but does not move is visible for what it is (session 154)', () => {
  it('publishes the age of the tick, and a stalled world says so in both endpoints', async () => {
    const rt = server.runtimes.get('society')!;
    const watch = server.stalls.get('society')!;
    const wasPaused = rt.row.paused;
    const liveTick = rt.row.tick;
    try {
      // A world that has just moved is fresh, and a paused one is never an alarm.
      watch.note(liveTick);
      rt.row.paused = 0;
      const fresh = (await get('/api/status')).json() as {
        stall: { cadenceMs: number; thresholdSeconds: number; unmovedSeconds: number; stalled: boolean } | null;
      };
      expect(fresh.stall).not.toBeNull();
      expect(fresh.stall!.cadenceMs).toBe(250);
      expect(fresh.stall!.thresholdSeconds).toBeGreaterThan(0);
      expect(fresh.stall!.stalled).toBe(false);
      expect((await get('/api/health')).json().stalled).toBe(false);

      // The same world, two minutes without a tick, unpaused: that is a stall,
      // and both endpoints say it (the host probe names it; a monitor that reads
      // only health is not blind to it either).
      watch.note(liveTick, Date.now() - 120_000);
      const stalled = (await get('/api/status')).json() as {
        stall: { unmovedSeconds: number; stalled: boolean };
      };
      expect(stalled.stall.stalled).toBe(true);
      expect(stalled.stall.unmovedSeconds).toBeGreaterThanOrEqual(120);
      expect((await get('/api/health')).json().stalled).toBe(true);

      // Paused is not stalled: the admin may hold a world for hours.
      rt.row.paused = 1;
      const paused = (await get('/api/status')).json() as { stall: { unmovedSeconds: number; stalled: boolean } };
      expect(paused.stall.stalled).toBe(false);
      expect(paused.stall.unmovedSeconds).toBe(0);
    } finally {
      rt.row.paused = wasPaused;
      watch.note(liveTick);
    }
  });
});

describe('a body sheet is fetched when it is opened, never broadcast (session 142)', () => {
  it('carries the count on the live state and the records on the sheet', async () => {
    const { cookie } = await login(OWNER, NEW_PASSWORD);
    const state = await get('/api/world/state', cookie);
    expect(state.statusCode).toBe(200);
    const body = state.json().bodies[0];
    // The live feed is what a map draws: a count, never the list (a mind holds
    // hundreds of records and the feed is written once a second per screen).
    expect('techniques' in body).toBe(false);
    expect(body.techniqueCount).toBeTypeOf('number');

    const sheet = await get(`/api/world/body/${encodeURIComponent(body.id)}/sheet`, cookie);
    expect(sheet.statusCode).toBe(200);
    const view = sheet.json().body;
    expect(view.id).toBe(body.id);
    expect(Array.isArray(view.techniques)).toBe(true);
    // The sheet is the whole record set: the count on the feed and the list on
    // the sheet are the same number, so a section header never lies.
    expect(view.techniques.length).toBe(view.techniqueCount);

    const missing = await get('/api/world/body/not-a-body/sheet', cookie);
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error).toBe('NO_BODY');
  });
});

describe('the chronicle is observable', () => {
  it('serves a paginated chronicle and a snapshot with provenance', async () => {
    const { cookie } = await login(OWNER, NEW_PASSWORD);
    const chronicle = await get('/api/chronicle?limit=10', cookie);
    expect(chronicle.statusCode).toBe(200);
    expect(Array.isArray(chronicle.json().events)).toBe(true);
    const snapshot = await get('/api/world/snapshot', cookie);
    expect(snapshot.statusCode).toBe(200);
    const body = snapshot.json();
    expect(body.format).toBe('ais-world-snapshot/1');
    expect(body.params.chunkTiles).toBe(32);
    expect(body.digest).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('the accounts this world did not create', () => {
  /**
   * The report the deployment did not have on 2026-12-15: an account inserted
   * straight into the live database by a harness, and no place in the product
   * that would ever have said so. The endpoint reports; it deletes nothing, and
   * the account list of a world is its administrator's business, never its
   * members' and never an anonymous caller's.
   */
  it('reports debris to the administrator, refuses the rest, and leaves the rows alone', async () => {
    const owner = await login(OWNER, NEW_PASSWORD);
    const member = await login(MEMBER, 'giulio-secret-4402');

    const clean = await get('/api/admin/debris', owner.cookie);
    expect(clean.statusCode).toBe(200);
    expect(clean.json().accounts).toEqual([]);
    expect(clean.json().world).toBe('society');
    expect(clean.json().rule).toMatch(/never by a harness/);

    // Inserted the way a harness inserted one: around both of the world's doors.
    server.store.db.prepare(`
      INSERT INTO users (id, email, display_name, password_hash, role, status, must_change_password, totp_enabled, created_at)
      VALUES ('shot-user', 'shot@local.invalid', 'shot', 'scrypt$c2FsdA$aGFzaA', 'user', 'active', 0, 0, 0)
    `).run();
    try {
      const reported = await get('/api/admin/debris', owner.cookie);
      expect(reported.statusCode).toBe(200);
      expect(reported.json().accounts.map((a: { id: string }) => a.id)).toEqual(['shot-user']);
      expect(reported.json().accounts[0].reasons).toEqual(['created-at-zero', 'reserved-address']);
      // It reports: the row is still there for its owner to remove.
      expect(server.store.getUserById('shot-user')).not.toBeNull();

      expect((await get('/api/admin/debris', member.cookie)).statusCode).toBe(403);
      expect((await get('/api/admin/debris')).statusCode).toBe(401);
    } finally {
      // The world is left exactly as this test found it.
      server.store.db.prepare('DELETE FROM users WHERE id = ?').run('shot-user');
    }
    const after = await get('/api/admin/debris', owner.cookie);
    expect(after.json().accounts).toEqual([]);
  });
});
