import { describe, expect, it } from 'vitest';
import { POLICY, WORLD, freshWorldPolicy, learningOf } from '@ais/world';
import {
  createRuntime, policySummary, prepareSave, simMinutesPerTick, stateDigest, stepRuntime, type WorldRow,
} from '../src/sim';

function worldRow(seed: number, simState = '{}'): WorldRow {
  // Eight times real time: the tick advances six simulated minutes per step, so
  // a test can let the band live days instead of hours. Nothing else changes —
  // the cadence of the policy is in simulated minutes, like every other clock.
  return {
    id: 'test', name: 'test', seed, owner_id: 'u', tick: 0, speed: 8, paused: 0,
    sim_state: simState, created_at: 0, updated_at: 0,
  };
}

/** Let the world live `days` at the server's own pace, through its own tick. */
function live(seed: number, days: number): ReturnType<typeof createRuntime> {
  const rt = createRuntime(worldRow(seed));
  const end = days * WORLD.MINUTES_PER_DAY;
  const step = simMinutesPerTick() * rt.row.speed;
  while (rt.row.tick < end) stepRuntime(rt);
  return rt;
}

describe('the band learns inside the tick', () => {
  it('takes steps of its own, and the weights it decides with move', () => {
    const rt = live(1234, 3);
    const summary = policySummary(rt);
    expect(summary.steps).toBeGreaterThan(0);
    expect(summary.steps).toBeLessThanOrEqual(Math.ceil((3 * WORLD.MINUTES_PER_DAY) / POLICY.TRAIN_EVERY_MINUTES) + 1);
    expect(summary.hash).not.toBe(freshWorldPolicy(1234).hash);
    expect(summary.samples).toBeGreaterThan(0);
    expect(summary.acts).toBeGreaterThan(rt.sim.bodies.length);
    // The policy the tick used is the one the snapshot holds.
    expect(rt.sim.policy.hash).toBe(summary.hash);
    expect(rt.sim.policy.steps).toBe(summary.steps);
  }, 300_000);

  it('is the same world at the same minute: the same seed takes the same steps', () => {
    const a = live(42, 2);
    const b = live(42, 2);
    expect(b.sim.policy.hash).toBe(a.sim.policy.hash);
    expect(b.sim.policy.steps).toBe(a.sim.policy.steps);
    expect(stateDigest(b.row, b.sim, 0)).toBe(stateDigest(a.row, a.sim, 0));
    // A different seed is a different life, and a different mind.
    const other = live(43, 2);
    expect(other.sim.policy.hash).not.toBe(a.sim.policy.hash);
  }, 300_000);

  it('is not a claim: a body without enough outcomes is "not yet demonstrated"', () => {
    const fresh = createRuntime(worldRow(7));
    const none = policySummary(fresh);
    expect(none.demonstrated).toBe(0);
    expect(none.notYet).toBe(0);
    expect(none.steps).toBe(0);
    const rt = live(7, 2);
    const lived = policySummary(rt);
    // The two counts partition the bodies that have measured something: nobody is
    // counted twice, nobody is counted "learned" without the evidence of two
    // windows, and a body with nothing measured is in neither count.
    const measured = rt.sim.bodies.filter((b) => b.policy && learningOf(b.policy).samples > 0);
    expect(lived.demonstrated + lived.notYet).toBe(measured.length);
    for (const body of measured) {
      const verdict = learningOf(body.policy!);
      if (verdict.demonstrated) expect(verdict.samples).toBeGreaterThanOrEqual(POLICY.PROOF_WINDOW * 2);
      else expect(verdict.verdict).toBe('learning not yet demonstrated');
    }
  }, 300_000);
});

describe('the policy is state, like any other', () => {
  it('survives a snapshot: the same weights, the same steps, the same digest', () => {
    const rt = live(1234, 1);
    const saved = prepareSave(rt);
    const back = createRuntime(saved);
    expect(back.sim.policy.hash).toBe(rt.sim.policy.hash);
    expect(back.sim.policy.steps).toBe(rt.sim.policy.steps);
    expect(back.sim.policy.pool.length).toBe(rt.sim.policy.pool.length);
    expect(stateDigest(back.row, back.sim, 0)).toBe(stateDigest(rt.row, rt.sim, 0));
    // And it keeps living from there: the world continues, it does not restart.
    const before = back.sim.policy.steps;
    stepRuntime(back);
    expect(back.sim.policy.steps).toBeGreaterThanOrEqual(before);
  }, 300_000);

  it('gives an older snapshot the seed\'s first weights instead of inventing a past', () => {
    // A snapshot written before S5 has no `policy` field at all.
    const old = JSON.parse(JSON.stringify(createRuntime(worldRow(1234)))) as {
      sim: Record<string, unknown>;
    };
    delete old.sim.policy;
    const row = worldRow(1234, JSON.stringify(old.sim));
    const rt = createRuntime(row);
    expect(rt.sim.policy.steps).toBe(0);
    expect(rt.sim.policy.hash).toBe(freshWorldPolicy(1234).hash);
    expect(rt.sim.policy.pool).toEqual([]);
    // The bodies of that snapshot have no policy state either, and start empty.
    expect(rt.sim.bodies.every((b) => b.policy !== null && b.policy.acts === 0)).toBe(true);
  });

  it('is in the digest: two policies are two worlds even at the same minute', () => {
    const rt = createRuntime(worldRow(1234));
    const digestBefore = stateDigest(rt.row, rt.sim, 0);
    rt.sim.policy.steps = 1;
    rt.sim.policy.hash = 'deadbeefdeadbeef';
    expect(stateDigest(rt.row, rt.sim, 0)).not.toBe(digestBefore);
  });
});
