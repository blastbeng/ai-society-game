import { describe, expect, it } from 'vitest';
import {
  COLLECTIVE, LEADER, WORLD, agreedDecision, collectiveCandidate, leadsWith, reflexChoices,
} from '@ais/world';
import { Deliberator } from '../src/deliberate';
import { createRuntime, stepRuntime, type SimEvent, type WorldRuntime } from '../src/sim';

/**
 * The second form a decision takes (S4, `lead.ts`): a group that has been
 * following one of its own does not vote — it walks where that body was already
 * going, and the chronicle names who was followed. This is the end-to-end proof
 * that the mechanism reaches the same door the will and the majority use.
 *
 * The cadences of a question are in simulated minutes and the rate floor is in
 * real milliseconds, so a test that steps days in a few real milliseconds would
 * otherwise ask almost nothing: the floor is off here, as in every test but its
 * own (`will-floor.test.ts`).
 */

const GATE_OFF = { minRealMs: 0 } as const;
const SEED = 1234;

/** A standing of `n` distinct people, each having fallen in at `tick`. */
function followedBy(n: number, tick: number) {
  return { followers: Array.from({ length: n }, (_, i) => ({ id: `follower-${i}`, at: tick })) };
}

function runtime(tick = 0): WorldRuntime {
  return createRuntime({
    id: 'test', name: 'test', seed: SEED, owner_id: 'u', tick, speed: 1, paused: 0,
    sim_state: '{}', created_at: 0, updated_at: 0,
  });
}

/** Step the world until a group exists, exactly as a running world would. */
function stepToGroup(rt: WorldRuntime): number {
  const end = 3 * WORLD.MINUTES_PER_DAY;
  for (let tick = 0; tick < end; tick += 8) {
    rt.row.tick = tick;
    stepRuntime(rt);
    const cluster = collectiveCandidate(rt.bodyWorld, rt.sim.bodies, rt.row.tick);
    if (!cluster) continue;
    // A group, not merely a cluster: the first one this band forms (tick 936.05,
    // session 140) has a member whose own answer differs from the majority's and
    // names a place — the leader a group can be driven by. Asking only for a
    // cluster returned groups in which every member agreed, so the probe below
    // had nobody to follow, and it read as a defect of the mechanism.
    const choices = reflexChoices(rt.bodyWorld, cluster, rt.row.tick, rt.sim.bodies);
    const majority = agreedDecision(choices, cluster);
    if (cluster.members.some((m) => leadsWith(majority, choices.find((c) => c.id === m.id) ?? null))) {
      return rt.row.tick;
    }
  }
  throw new Error('the band never had a need failing in common');
}

describe('a group follows the one it has been following (S4)', () => {
  it('carries the leader\'s own placed answer instead of the majority, and says who it followed', async () => {
    const rt = runtime();
    const tick = stepToGroup(rt);
    // Start from nobody followed: what the band accrued while it was stepped to a
    // group is a fact of that run, not of this test.
    for (const body of rt.sim.bodies) body.standing = null;
    const cluster = collectiveCandidate(rt.bodyWorld, rt.sim.bodies, tick)!;
    const choices = reflexChoices(rt.bodyWorld, cluster, tick, rt.sim.bodies);
    const majority = agreedDecision(choices, cluster);
    // A member whose own answer differs from the majority's and names a place:
    // that is the answer a group can be led to.
    const candidate = cluster.members.find((member) => leadsWith(majority, choices.find((c) => c.id === member.id) ?? null));
    expect(candidate).toBeDefined();
    candidate!.standing = followedBy(LEADER.MIN_FOLLOWS, tick);
    const choice = choices.find((c) => c.id === candidate!.id)!;

    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, emit: (event) => events.push(event) });
    await deliberator.maybeConvene(rt);

    const decided = events.find((e) => e.kind === 'collective' && (e.data as Record<string, unknown>).state === 'decided');
    expect(decided).toBeTruthy();
    expect((decided!.data as Record<string, unknown>).ledBy).toBe(candidate!.id);
    expect((decided!.data as Record<string, unknown>).ledFollows).toBe(LEADER.MIN_FOLLOWS);
    // Every bound body holds the leader's own place and verb — one answer, not a
    // tally of everybody's.
    const bound = rt.sim.bodies.filter((b) => (b.intent?.sharedBy ?? 0) > 1);
    expect(bound.length).toBeGreaterThanOrEqual(COLLECTIVE.MIN_MEMBERS);
    for (const body of bound) {
      expect(body.intent!.action).toBe(choice.action);
      expect(body.intent!.x).toBe(choice.x);
      expect(body.intent!.y).toBe(choice.y);
    }
  });

  it('decides by majority when nobody has been followed', async () => {
    const rt = runtime();
    stepToGroup(rt);
    for (const body of rt.sim.bodies) body.standing = null;
    const events: SimEvent[] = [];
    const deliberator = new Deliberator({ ...GATE_OFF, client: null, emit: (event) => events.push(event) });
    await deliberator.maybeConvene(rt);
    const bound = rt.sim.bodies.filter((b) => (b.intent?.sharedBy ?? 0) > 1);
    expect(bound.length).toBeGreaterThanOrEqual(COLLECTIVE.MIN_MEMBERS);
    // No leader was named, and nothing about the majority changed: every listed
    // decision was the band's own.
    for (const event of events) {
      expect((event.data as Record<string, unknown>).ledBy ?? null).toBeNull();
    }
  });

  it('is identical twice from the same state: who is followed is not a race', async () => {
    const a = runtime();
    const b = runtime();
    expect(stepToGroup(a)).toBe(stepToGroup(b));
    for (const body of [...a.sim.bodies, ...b.sim.bodies]) body.standing = null;
    a.sim.bodies[0].standing = followedBy(LEADER.MIN_FOLLOWS, a.row.tick);
    b.sim.bodies[0].standing = followedBy(LEADER.MIN_FOLLOWS, b.row.tick);
    const first = new Deliberator({ ...GATE_OFF, client: null });
    const second = new Deliberator({ ...GATE_OFF, client: null });
    await Promise.all([first.maybeConvene(a), second.maybeConvene(b)]);
    expect(a.sim.bodies.map((body) => body.intent?.action ?? null))
      .toEqual(b.sim.bodies.map((body) => body.intent?.action ?? null));
  });

  it('counts people, never events and never the body itself', async () => {
    const rt = runtime();
    // Four days of the band living, with the group convening as it does in a
    // world: orders travel, people fall in, and whatever standing was credited
    // is a set of distinct people who actually followed.
    const deliberator = new Deliberator({ ...GATE_OFF, client: null });
    for (let tick = 0; tick < 4 * WORLD.MINUTES_PER_DAY; tick += 8) {
      rt.row.tick = tick;
      stepRuntime(rt);
      await deliberator.maybeConvene(rt);
    }
    let recorded = 0;
    for (const body of rt.sim.bodies) {
      const followers = body.standing?.followers ?? [];
      recorded += followers.length;
      const ids = followers.map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain(body.id);
      for (const id of ids) expect(rt.sim.bodies.some((b) => b.id === id)).toBe(true);
    }
    expect(recorded).toBeGreaterThan(0);
  });
});
