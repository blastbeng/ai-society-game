/**
 * A decision taken together (S4).
 *
 * This module is *capability*, not content. It knows one thing the body layer
 * already knows — which need of a body is failing, by how much, in the unit of
 * that need — and one thing the world already is: a place where several bodies
 * stand close to each other with the same thing going wrong at the same time.
 * Out of those two it makes a **group**: the bodies that share the same failing
 * need within reach of each other.
 *
 * What the group does with the fact of being a group is one question, asked
 * outside the tick like every other question the world asks a model, and one
 * answer that is validated as an intention over the bodies' own primitive verbs
 * — the same vocabulary, the same validator, the same door onto the reflex
 * layer that may always refuse it. With no model the group still decides: it
 * does what most of its own bodies were about to do, which is the only
 * agreement that exists without a language.
 *
 * Nothing here names an institution, a role, a procedure, a rank or a custom.
 * There is no vote, no chief, no rule of order: there is a shared need, a reach,
 * and an answer that either lands on the bodies or does not.
 */

import { PROBE_ID_SUFFIX } from '@ais/policy';
import { COLLECTIVE } from './params';
import { notePractice, type Practice } from './norm';
import {
  decide, factsOfBody, type Body, type BodyAction, type BodyWorld,
} from './body';
import { failingNeedOf, type Comparator, type FactKey } from './ontology';
import type { Intention } from './will';

/** The need every member of a group has in common, and how deep it is. */
export interface CollectiveNeed {
  fact: FactKey;
  healthy: Comparator;
  /** How far past the body layer's own threshold it is, in steps of that fact. */
  depth: number;
}

/** Bodies that stand within reach of each other with the same need failing. */
export interface CollectiveCluster {
  need: CollectiveNeed;
  /** The members, in the band's own order. Deterministic, never by chance. */
  members: Body[];
  /** The deepest need in the group: the body that is worst off is its seed. */
  seed: Body;
  /** Where the group stands: the mean of its members, in tiles. */
  x: number;
  y: number;
  /** The furthest a member stands from another, in tiles. */
  spreadTiles: number;
}

/** One member's own answer, before anything is decided together. */
export interface ReflexChoice {
  id: string;
  action: BodyAction;
  x: number | null;
  y: number | null;
}

/**
 * The group that must decide, if there is one.
 *
 * A body takes part when its own need is past the layer's threshold by at least
 * `TRIGGER_DEPTH` of that fact's resolution and another body in `REACH_TILES`
 * has *the same* need failing: two people who are cold together are a group,
 * a cold one and a thirsty one are two people. The deepest need in the band
 * proposes the group; the members are the bodies of that need within reach of
 * it. If that group is too small to be a group, the next deepest is tried, in
 * the band's own order, so the answer is the same on every machine and every
 * reload.
 */
export function collectiveCandidate(world: BodyWorld, bodies: Body[], tick: number): CollectiveCluster | null {
  const living = bodies.filter((b) => !b.cause);
  if (living.length < COLLECTIVE.MIN_MEMBERS) return null;
  const needs = living.map((b) => failingNeedOf(factsOfBody(world, b, tick)));
  const seeds = living
    .map((body, i) => ({ body, need: needs[i], i }))
    .filter((s) => s.need != null && s.need.depth >= COLLECTIVE.TRIGGER_DEPTH)
    // Deepest first; a tie is settled by the band's own order, never by a clock.
    .sort((a, b) => (b.need!.depth - a.need!.depth) || (a.i - b.i));
  for (const seed of seeds) {
    const need = seed.need!;
    const members: Body[] = [];
    for (let i = 0; i < living.length; i++) {
      const other = needs[i];
      if (!other || other.fact !== need.fact || other.healthy !== need.healthy) continue;
      if (Math.hypot(living[i].x - seed.body.x, living[i].y - seed.body.y) > COLLECTIVE.REACH_TILES) continue;
      members.push(living[i]);
    }
    if (members.length < COLLECTIVE.MIN_MEMBERS) continue;
    let sx = 0;
    let sy = 0;
    for (const m of members) {
      sx += m.x;
      sy += m.y;
    }
    let spread = 0;
    for (const m of members) {
      for (const n of members) spread = Math.max(spread, Math.hypot(m.x - n.x, m.y - n.y));
    }
    return { need, members, seed: seed.body, x: sx / members.length, y: sy / members.length, spreadTiles: spread };
  }
  return null;
}

/**
 * What each member's own body was about to do, before the group said anything.
 *
 * It is the reflex layer itself, run on a copy: no second opinion about what a
 * body wants, no formula copied from `decide`. The copy is marked as a probe
 * (`PROBE_ID_SUFFIX`): a question, not a life. It files no experience, takes no
 * work request and leaves no route in the world's cache under the name of a
 * body that never walked it.
 */
export function reflexChoices(world: BodyWorld, cluster: CollectiveCluster, tick: number, band: Body[]): ReflexChoice[] {
  return cluster.members.map((member) => {
    const probe: Body = { ...structuredClone(member), id: `${member.id}${PROBE_ID_SUFFIX}`, intent: null };
    decide(world, probe, tick, band);
    world.setRoute(probe.id, '', null);
    return {
      id: member.id,
      action: probe.action,
      x: Number.isFinite(probe.goalX) ? probe.goalX : null,
      y: Number.isFinite(probe.goalY) ? probe.goalY : null,
    };
  });
}

/** An answer the group holds, before it is stamped as an intention. */
export interface CollectiveDecision {
  action: BodyAction;
  x: number | null;
  y: number | null;
  minutes: number;
  because: string;
}

/**
 * The agreement that exists without a language: what most of the group's own
 * bodies were about to do anyway.
 *
 * A tie is settled by a total order of the verbs, never by chance, so two
 * machines and two replays agree on what a group wanted. The place is where the
 * first voter of the winning action was going — the members are in the band's
 * own order, so that voter is the same one every time — and the group therefore
 * converges on one pool, one bank, one windbreak, rather than on the average of
 * nowhere.
 */
export function agreedDecision(choices: ReflexChoice[], cluster: CollectiveCluster): CollectiveDecision | null {
  void cluster;
  if (!choices.length) return null;
  const vote = (action: BodyAction): { count: number; place: ReflexChoice | null } => {
    const voters = choices.filter((c) => c.action === action);
    return { count: voters.length, place: voters.find((c) => c.x != null && c.y != null) ?? null };
  };
  const actions = [...new Set(choices.map((c) => c.action))].sort();
  let best: { action: BodyAction; count: number } | null = null;
  for (const action of actions) {
    const n = vote(action).count;
    if (!best || n > best.count) best = { action, count: n };
  }
  if (!best) return null;
  const place = vote(best.action).place;
  return {
    action: best.action,
    x: place?.x ?? null,
    y: place?.y ?? null,
    minutes: COLLECTIVE.INTENT_MINUTES,
    because: '',
  };
}

/** A body for which an agreement was the one that made the place a practice. */
export interface PracticeBorn {
  bodyId: string;
  practice: Practice;
}

/** What binding a group did: who was bound, and whose memory it changed. */
export interface CollectiveResult {
  /** The members that were given the intention, in the band's own order. */
  given: string[];
  /** The members for which this was the `NORM.REPEATS`-th agreement. */
  born: PracticeBorn[];
}

/**
 * Hand the group's decision to every member as one intention.
 *
 * It is the same door the will uses: an order over a verb the body already has,
 * with a place if the decision names one, and an expiry. `sharedBy` is what
 * makes it *the group's* order rather than one person's — the sheet says so, and
 * the body layer lets it choose the place of an action the reflex is taking
 * anyway, which is the only thing an agreement can change in a body that is
 * already failing.
 *
 * Returns the ids that were actually given the intention — a member that died
 * while the question was being asked is not a participant any more — and the
 * bodies for which this agreement was the one that turned the place into a
 * practice (S4, `norm.ts`): the chronicle says that once, at the crossing.
 */
export function applyCollective(members: Body[], decision: CollectiveDecision, tick: number, need?: string): CollectiveResult {
  const given: string[] = [];
  const born: PracticeBorn[] = [];
  for (const member of members) {
    if (member.cause) continue;
    /**
     * What this agreement adds to the member's memory (S4): the same need, the
     * same verb, the same place, often enough and it is a practice — the place
     * its people go, kept after the thirty minutes of the order are over. It is
     * noted here and not where the chronicle is written, because binding a group
     * *is* the agreement: any path that hands an order to a group hands its
     * memory too, and the world has one of those.
     */
    if (need && decision.x != null && decision.y != null) {
      const noted = notePractice(member.practices ?? [], {
        need: need as FactKey,
        action: decision.action,
        x: decision.x,
        y: decision.y,
        tick,
      });
      member.practices = noted.practices;
      if (noted.born) born.push({ bodyId: member.id, practice: noted.practices.find((p) => p.need === need && p.action === decision.action)! });
    }
    /**
     * A body that already holds an order of its own keeps it (S4, session 115).
     *
     * An agreement is a *place its people walk to*; falling in with the band must
     * never overwrite a decision that body itself made — the same rule a carried
     * order already obeys (`carry.ts`: "a body with an order of its own keeps
     * it"). Until this guard existed, a group's answer written the same turn as
     * one of its members' own deliberation silently replaced that member's
     * intention: measured on seed 1234, a body walking to feed a person it had
     * named had its order swapped for the group's and handed nothing. The place
     * is still remembered below as the group's practice — the member keeps its
     * decision, not its memory of what the others chose.
     */
    const own = member.intent;
    if (own && !own.sharedBy && tick <= own.until) continue;
    const intention: Intention = {
      action: decision.action,
      x: decision.x,
      y: decision.y,
      minutes: Math.max(1, Math.min(COLLECTIVE.INTENT_MINUTES, Math.round(decision.minutes))),
      because: decision.because,
      issuedAt: tick,
      until: tick + COLLECTIVE.INTENT_MINUTES,
      sharedBy: members.length,
      // What the decision is about, and the first of its hands. A body that
      // joins it later copies both, so the chronicle can name the need and say
      // how far from the group the order travelled.
      need,
      hops: 0,
    };
    member.intent = intention;
    given.push(member.id);
  }
  return { given, born };
}

/** What the chronicle and the Codex say happened: never a word the world invented. */
export interface CollectiveRecord {
  tick: number;
  /** The failing need the group had in common, as the body layer names it. */
  need: string;
  depth: number;
  members: string[];
  action: BodyAction;
  x: number | null;
  y: number | null;
  via: 'model' | 'outcome';
  /** How many members' own bodies wanted something else before the group spoke. */
  diverged: number;
}
