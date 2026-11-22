/**
 * What a spark does in this world: how fast a front runs, how far each part of
 * it gets, when it stops, what it leaves behind and what the sea does to it. The
 * numbers the fire's parameters were chosen against, printed from the shipped
 * code and nothing else.
 *
 *   npx tsx scripts/measure-fire.ts --seeds 1234,42 --hours 36
 */
import {
  BodyWorld, FIRE, WORLD, advanceFire, burntAreaTiles, burntAt, findSpawn, fireReach, fireShape, groundFood,
  headOf, ignitionRefusal, spawnBand, spreadRate, stepBodies, tileAt, weatherAt, type Fire,
} from '@ais/world';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const seeds = arg('seeds', '1234,42').split(',').map((s) => Number(s.trim()));
const hours = Number(arg('hours', '36'));
const step = Number(arg('step', '1')); // simulated minutes per step

/** The first minute (from the world's first day) at which the place would take a spark. */
function dryMinute(seed: number, x: number, y: number): number | null {
  for (let t = 0; t < 60 * 24 * 30; t += 30) if (!ignitionRefusal(seed, t, x, y)) return t;
  return null;
}

/** Ground that carries a flame, in rings around the spawn. */
function burnable(seed: number, spawn: { x: number; y: number }): { x: number; y: number } | null {
  for (let r = 8; r <= 240; r += 4) {
    for (let a = 0; a < 20; a++) {
      const ang = (a / 20) * Math.PI * 2 + r * 0.09;
      const x = Math.round(spawn.x + Math.cos(ang) * r);
      const y = Math.round(spawn.y + Math.sin(ang) * r);
      const t = tileAt(seed, x, y);
      if (t.water) continue;
      if (groundFood(t.biome, t.moisture, false) < 0.25) continue;
      if (dryMinute(seed, x, y) == null) continue;
      return { x, y };
    }
  }
  return null;
}

/** A fire of no reach yet, the way the hand lights one. */
function spark(seed: number, x: number, y: number, tick: number): Fire {
  const head = headOf(seed, tick, x, y);
  return {
    id: 'measure', x, y, tick,
    dx: head.dx, dy: head.dy, windSpeed: head.windSpeed,
    radii: new Array(FIRE.SECTORS).fill(FIRE.SPARK_TILES), until: null, by: 'measure',
  };
}

for (const seed of seeds) {
  const spawn = findSpawn(seed);
  const place = burnable(seed, spawn);
  if (!place) {
    console.log(`seed ${seed}: no burnable place found`);
    continue;
  }
  const tick0 = dryMinute(seed, place.x, place.y)!;
  let fire = spark(seed, place.x, place.y, tick0);
  const air0 = weatherAt(seed, tick0, place.x, place.y);
  const rate0 = spreadRate(seed, fire, tick0);
  const tile0 = tileAt(seed, place.x, place.y);
  console.log(`\nseed ${seed} — fire at ${place.x},${place.y} at minute ${tick0} (day ${(tick0 / WORLD.MINUTES_PER_DAY).toFixed(2)})`);
  console.log(`  air: ${air0.temperature.toFixed(1)} °C, wind ${air0.windSpeed.toFixed(1)} m/s, humidity ${(air0.humidity * 100).toFixed(0)} %, precipitation ${air0.precipitation.toFixed(2)} mm/h, wetness ${air0.wetness.toFixed(2)}`);
  console.log(`  fuel at the ignition: ${(groundFood(tile0.biome, tile0.moisture, false)).toFixed(2)}`);
  console.log(`  head rate at ignition: ${rate0.toFixed(2)} tiles/min (${(rate0 * WORLD.TILE_METRES).toFixed(1)} m/min)`);

  // Integrate the shipped rule, minute by minute, until it stops or the horizon.
  let tick = tick0;
  let stopped: string | null = null;
  const limit = tick0 + hours * 60;
  while (tick < limit) {
    tick += step;
    const out = advanceFire(seed, fire, tick, step);
    fire = out.fire;
    if (out.stopped) {
      stopped = out.stopped;
      fire = { ...fire, until: tick };
      break;
    }
  }
  const shape = fireShape(fire);
  const area = burntAreaTiles(fire);
  const longest = Math.max(...shape.radii);
  const shortest = Math.min(...shape.radii);
  console.log(`  ${stopped ? `out after ${((fire.until! - tick0) / 60).toFixed(1)} h: ${stopped}` : 'still running at the horizon'}`);
  console.log(`  reach ${fireReach(fire).toFixed(1)} tiles (${(fireReach(fire) * WORLD.TILE_METRES).toFixed(0)} m): longest sector ${longest.toFixed(1)} tiles, shortest ${shortest.toFixed(1)} — downwind/upwind ${(longest / Math.max(shortest, 0.05)).toFixed(1)}×`);
  console.log(`  ground burnt: ${Math.round(area)} tiles (${(area * WORLD.TILE_METRES * WORLD.TILE_METRES / 10_000).toFixed(1)} ha)`);
  console.log(`  comes back: ${FIRE.REGROWTH_DAYS} days`);

  // How big it gets when nobody puts it out: the same front, thirty days at the
  // engine's own step. A fire is a process with a place, not a ring that sweeps
  // the planet — what bounds it is the ground it can stand on.
  let long = spark(seed, place.x, place.y, tick0);
  let longOut: string | null = null;
  for (let t = tick0 + 16; t <= tick0 + 30 * 24 * 60; t += 16) {
    const out = advanceFire(seed, long, t, 16);
    long = out.fire;
    if (out.stopped) { longOut = out.stopped; break; }
  }
  console.log(`  thirty days on: ${longOut ? `out: ${longOut}` : 'still running'} — reach ${fireReach(long).toFixed(1)} tiles, ground burnt ${Math.round(burntAreaTiles(long))} tiles`);

  // What the sea does to it: every water tile inside the fire's own box, and how
  // many of them the scar claims. A front stops at a bank, and the polygon its
  // sectors trace can close over a bay — the ground is the answer, not the shape.
  const R = Math.ceil(fireReach(fire)) + 2;
  let wet = 0;
  let wetScarred = 0;
  for (let y = fire.y - R; y <= fire.y + R; y++) {
    for (let x = fire.x - R; x <= fire.x + R; x++) {
      const t = tileAt(seed, x, y);
      if (!t.water) continue;
      wet++;
      if (burntAt([fire], x, y, tick, t) > 0) wetScarred++;
    }
  }
  console.log(`  water in the fire's box: ${wet} tiles, of which scarred: ${wetScarred}`);

  // What the flame front does to a body that stands in it: a real body of the
  // band, placed on the ring of a running front and stepped minute by minute.
  const world = new BodyWorld(seed);
  const front: Fire = { ...fire, radii: new Array(FIRE.SECTORS).fill(6), until: null };
  const ring = fireShape(front);
  const bx = front.x + ring.dx * (ring.reach - 1);
  const by = front.y + ring.dy * (ring.reach - 1);
  world.now = tick0;
  const band = spawnBand(seed, spawn, tick0, world);
  const body = band[0];
  body.x = bx;
  body.y = by;
  body.injury = 0;
  world.setFires([front]);
  const heat = world.heatHere(Math.round(bx), Math.round(by));
  const before = { injury: body.injury, core: body.coreC, health: body.health };
  for (let i = 1; i <= 5; i++) stepBodies(world, [body], tick0 + i, 1);
  console.log(`  flame front at the body: heat ${heat}`);
  console.log(`  five minutes in the front: core ${before.core.toFixed(1)} -> ${body.coreC.toFixed(1)} °C, injury ${before.injury.toFixed(2)} -> ${body.injury.toFixed(2)}, health ${before.health.toFixed(3)} -> ${body.health.toFixed(3)}`);
}
