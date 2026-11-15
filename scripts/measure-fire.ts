/**
 * What a spark does in this world: how fast the head runs, how far it gets, when
 * it stops and what it leaves behind. The numbers the fire's parameters were
 * chosen against, printed from the shipped code and nothing else.
 *
 *   npx tsx scripts/measure-fire.ts --seeds 1234,42 --hours 36
 */
import {
  BodyWorld, FIRE, WORLD, burntAreaTiles, findSpawn, fireShape, groundFood, headOf, ignitionRefusal,
  spawnBand, spreadRate, stepBodies, tileAt, weatherAt, type Fire,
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

for (const seed of seeds) {
  const spawn = findSpawn(seed);
  const place = burnable(seed, spawn);
  if (!place) {
    console.log(`seed ${seed}: no burnable place found`);
    continue;
  }
  const tick0 = dryMinute(seed, place.x, place.y)!;
  const head = headOf(seed, tick0, place.x, place.y);
  let fire: Fire = {
    id: 'measure', x: place.x, y: place.y, tick: tick0,
    dx: head.dx, dy: head.dy, windSpeed: head.windSpeed,
    radiusTiles: FIRE.SPARK_TILES, until: null, by: 'measure',
  };
  const air0 = weatherAt(seed, tick0, place.x, place.y);
  const rate0 = spreadRate(seed, fire, tick0);
  console.log(`\nseed ${seed} — fire at ${place.x},${place.y} at minute ${tick0} (day ${(tick0 / WORLD.MINUTES_PER_DAY).toFixed(2)})`);
  console.log(`  air: ${air0.temperature.toFixed(1)} °C, wind ${air0.windSpeed.toFixed(1)} m/s, humidity ${(air0.humidity * 100).toFixed(0)} %, precipitation ${air0.precipitation.toFixed(2)} mm/h, wetness ${air0.wetness.toFixed(2)}`);
  console.log(`  fuel at the ignition: ${(groundFood(tileAt(seed, place.x, place.y).biome, tileAt(seed, place.x, place.y).moisture, false)).toFixed(2)}`);
  console.log(`  head rate at ignition: ${rate0.toFixed(2)} tiles/min (${(rate0 * WORLD.TILE_METRES).toFixed(1)} m/min)`);

  // Integrate the shipped rule, minute by minute, until it stops or the horizon.
  let tick = tick0;
  const limit = tick0 + hours * 60;
  while (fire.until == null && tick < limit) {
    tick += step;
    const rate = spreadRate(seed, fire, tick);
    if (rate <= 0) fire = { ...fire, until: tick };
    else fire = { ...fire, radiusTiles: fire.radiusTiles + rate * step };
  }
  const shape = fireShape(fire);
  const area = burntAreaTiles(fire);
  console.log(`  ${fire.until == null ? 'still running at the horizon' : `out after ${((fire.until - tick0) / 60).toFixed(1)} h`}`);
  console.log(`  head ${fire.radiusTiles.toFixed(1)} tiles (${(fire.radiusTiles * WORLD.TILE_METRES).toFixed(0)} m), long axis ${shape.rAlong.toFixed(1)} tiles, short ${shape.rAcross.toFixed(1)}`);
  console.log(`  ground burnt: ${Math.round(area)} tiles (${(area * WORLD.TILE_METRES * WORLD.TILE_METRES / 10_000).toFixed(1)} ha)`);
  console.log(`  comes back: ${FIRE.REGROWTH_DAYS} days`);

  // What the flame front does to a body that stands in it: a real body of the
  // band, placed on the ring of a running front and stepped minute by minute.
  const world = new BodyWorld(seed);
  const ring = fireShape({ ...fire, radiusTiles: 6, until: null });
  const bx = fire.x + ring.dx * (ring.rAlong - 1);
  const by = fire.y + ring.dy * (ring.rAlong - 1);
  world.now = tick0;
  const band = spawnBand(seed, spawn, tick0, world);
  const body = band[0];
  body.x = bx;
  body.y = by;
  body.injury = 0;
  world.setFires([{ ...fire, radiusTiles: 6, until: null }]);
  const heat = world.heatHere(Math.round(bx), Math.round(by));
  const before = { injury: body.injury, core: body.coreC, health: body.health };
  for (let i = 1; i <= 5; i++) stepBodies(world, [body], tick0 + i, 1);
  console.log(`  flame front at the body: heat ${heat}`);
  console.log(`  five minutes in the front: core ${before.core.toFixed(1)} -> ${body.coreC.toFixed(1)} °C, injury ${before.injury.toFixed(2)} -> ${body.injury.toFixed(2)}, health ${before.health.toFixed(3)} -> ${body.health.toFixed(3)}`);
}
