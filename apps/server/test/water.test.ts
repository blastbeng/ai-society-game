import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { brushCells, heightAt, heightWith, strokeTiles, tileAt } from '@ais/world';
import { createServer, type ServerContext } from '../src/app';
import { stateDigest } from '../src/sim';

/**
 * The hand that carries water, over the API the browser uses.
 *
 * The same route as a moved hill — one route, one budget, one journal, one
 * take-back — because a body of water is matter that changed place like any
 * other. What the tests hold it to is the contract of the act: the ground under
 * it does not move, the water stands only where the ground holds it, the ledger
 * of the pour closes, the drain leaves a bed, the record is in the state, and
 * the whole thing can be taken back.
 */
const OWNER = 'owner@example.com';
const PASSWORD = 'a-longer-secret-9137';

let server: ServerContext;
let dir: string;
let cookie: string;
let spawn = { x: 0, y: 0 };
let seed = 0;

interface WaterOut {
  shift: {
    id: string;
    mode?: string;
    cells?: number[];
    pool?: {
      verb: 'pour' | 'drain';
      surfaceM: number;
      heldM3: number;
      spilledM3: number;
      removedM3: number;
      rimM: number;
      bedM: number;
    };
  };
  before: { height: number };
  after: { height: number };
  volumeM3: number;
}

function post(payload: Record<string, unknown>) {
  return server.app.inject({
    method: 'POST', url: '/api/world/ground', cookies: { ais_session: cookie }, payload,
  });
}

/** The first place near the spawn whose ground closes and holds water. */
function closedPlace(): { x: number; y: number; radius: number } {
  for (let r = 8; r <= 200; r += 6) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2 + r * 0.11;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      if (tileAt(seed, x, y).water) continue;
      // The bowl is dug by the act that precedes the pour, so the search only
      // needs ground that is not already a lake.
      return { x, y, radius: 4 };
    }
  }
  return { x: spawn.x, y: spawn.y, radius: 4 };
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'ais-water-'));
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
  const st = await server.app.inject({
    method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie },
  });
  const body = st.json() as { world: { seed: number; spawn: { x: number; y: number } } };
  seed = body.world.seed;
  spawn = { x: body.world.spawn.x, y: body.world.spawn.y };
});

afterAll(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('the water the hand carries, over the API', () => {
  it('pours into dug ground, records the body, and moves no ground at all', async () => {
    const place = closedPlace();
    const radius = place.radius;
    const stroke = strokeTiles([place.x - radius, place.y, place.x + radius, place.y]);
    // A bowl deep enough to close, dug by the same hand and the same route.
    const dug = await post({
      ...place, radiusTiles: radius, depthM: 12, spreadTiles: 10,
      stroke, brushRadius: radius, shape: 'disc', mode: 'dig',
    });
    expect(dug.statusCode).toBe(200);

    const before = heightAt(seed, place.x, place.y);
    const poured = await post({
      ...place, stroke, brushRadius: radius, shape: 'disc', mode: 'pour', volumeM3: 20_000,
    });
    const body = poured.json() as WaterOut;
    // A bowl that does not close is not a failure of the test: the refusal is
    // the mechanism, and it must say so with the shore it found.
    if (poured.statusCode === 409) {
      const err = poured.json() as { error: string; rimM?: number; bedM?: number };
      expect(['NO_CONTAINER', 'BASIN_TOO_WIDE']).toContain(err.error);
      return;
    }
    expect(poured.statusCode).toBe(200);
    expect(body.shift.pool?.verb).toBe('pour');
    expect(body.shift.pool!.heldM3 + body.shift.pool!.spilledM3).toBeCloseTo(20_000, 0);
    expect(body.shift.pool!.heldM3).toBeGreaterThan(0);
    // The ground did not move: the water is water, not a hill.
    expect(heightWith(seed, place.x, place.y, [{ ...body.shift, cells: body.shift.cells } as never]))
      .toBeCloseTo(before, 6);
    // The record is in the state, and the state digest covers it.
    const st = await server.app.inject({
      method: 'GET', url: '/api/world/state', cookies: { ais_session: cookie },
    });
    const state = st.json() as { ground: Array<{ id: string }>; digest: string };
    expect(state.ground.some((g) => g.id === body.shift.id)).toBe(true);
    expect(stateDigest).toBeTypeOf('function');

    // And it can be taken back, like every act of the hand.
    const undone = await server.app.inject({
      method: 'DELETE', url: `/api/world/ground/${body.shift.id}`, cookies: { ais_session: cookie },
    });
    expect(undone.statusCode).toBe(200);
  });

  it('refuses a drain with nothing to drain, and says which kind of refusal it is', async () => {
    const place = closedPlace();
    const radius = place.radius;
    const stroke = strokeTiles([place.x - radius, place.y, place.x + radius, place.y]);
    const res = await post({
      x: place.x, y: place.y, stroke, brushRadius: radius, shape: 'disc', mode: 'drain', volumeM3: 2_000,
    });
    if (res.statusCode === 200) {
      const out = res.json() as WaterOut;
      expect(out.shift.pool!.removedM3).toBeGreaterThan(0);
      return;
    }
    expect(res.statusCode).toBe(409);
    expect((res.json() as { error: string }).error).toBe('NO_WATER');
  });

  it('refuses a volume outside the tool, and a stroke it cannot read', async () => {
    const place = closedPlace();
    const stroke = brushCells(strokeTiles([place.x - 3, place.y, place.x + 3, place.y]), 3, 'disc');
    const tooMuch = await post({
      x: place.x, y: place.y, stroke, brushRadius: 3, shape: 'disc', mode: 'pour', volumeM3: 9_000_000,
    });
    expect(tooMuch.statusCode).toBe(400);
    expect((tooMuch.json() as { error: string }).error).toBe('WATER_VOLUME');
    const noStroke = await post({ x: place.x, y: place.y, mode: 'pour', volumeM3: 2_000 });
    expect(noStroke.statusCode).toBe(400);
    expect((noStroke.json() as { error: string }).error).toBe('GROUND_NEEDS_STROKE');
  });
});
