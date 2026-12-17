import { clamp } from './noise';
import { SKILL, WORLD } from './params';

/**
 * Practice that becomes a specialty (S6, issue #11).
 *
 * A body that has gathered every day for a season gathers better than the same
 * body on its first morning: the hand learns where the food is, how to take it
 * and how much of it is worth the walk. This module is the **one** law of that
 * learning, kept apart from the body layer the way `store.ts` keeps the law of
 * spoilage: the yield the step multiplies by, the ranking the eyes read and the
 * sheet prints all come from the same two functions, because three formulas
 * would be three different worlds.
 *
 * It is a **capability**, not knowledge (Rule Zero): there is no catalogue of
 * trades, no craft, no name and no culture — a skill is keyed by the primitive
 * act that built it (`'forage'`, the vocabulary of `BodyAction`), and the world
 * at t=0 holds none. Nothing here decides *whether* a body should practise; the
 * body layer records an act when it performs one, and the decision layer reads
 * the level when it weighs one ground against another.
 *
 * The law has two halves, both monotone and bounded:
 *   - **Practice** closes a fixed share of the remaining gap per act:
 *     `level += SKILL.GAIN_PER_ACT * (1 − level)`, so a body approaches 1 and
 *     never passes it, and the first day teaches more than the hundredth.
 *   - **Forgetting** halves a level every `SKILL.FORGET_HALF_DAYS` days without
 *     the act: `level · 2^(−days / half)`. The decayed level is derived from the
 *     record and the tick when it is read, so the state stores only what was
 *     last written (`level`, `lastAt`) — the same shape as every other decaying
 *     measure in the world — and the digest of two identical worlds is identical.
 *
 * The yield is `skillFactor(level) = 1 + SKILL.YIELD_GAIN · level`: at full
 * practice the same ground gives a practiced body `YIELD_GAIN` more than a
 * novice, and at zero it gives the novice exactly what the world gave before
 * this module existed. The level is always clamped into [0,1], so no sequence
 * of acts and reloads can make a factor NaN, negative or unbounded.
 */

/** One practised act of one body, as it is written into the snapshot. */
export interface Skill {
  /** The primitive act that built it (`BodyAction`), e.g. `'forage'`. */
  task: string;
  /**
   * How much the practice was worth at `lastAt`, 0..1 — the last written level,
   * not the current one: what has been forgotten since is derived at read time
   * from `lastAt` and the tick (`skillLevel`).
   */
  level: number;
  /** Simulated minute of the last act that fed this level. */
  lastAt: number;
}

/** What the interface shows of one practised act: the level at this minute, and what it buys. */
export interface SkillView {
  task: string;
  /** Current level at the tick, after forgetting, 0..1. */
  level: number;
  /** The fractional yield bonus this level gives its act (0..SKILL.YIELD_GAIN). */
  bonus: number;
}

/** The record of one task, or undefined if the body has never practised it. */
export function skillOf(skills: readonly Skill[] | undefined, task: string): Skill | undefined {
  if (!Array.isArray(skills)) return undefined;
  return skills.find((s) => s.task === task);
}

/**
 * The level of `task` at `tick`, after what has been forgotten since `lastAt`.
 *
 * Pure: a function of the record and the tick only. A record written in the
 * future (a corrupted snapshot) decays nothing; a task never practised is 0; a
 * level outside [0,1] is clamped before the decay so a bad save cannot make the
 * factor negative or infinite.
 */
export function skillLevel(skills: readonly Skill[] | undefined, task: string, tick: number): number {
  const record = skillOf(skills, task);
  if (!record || !Number.isFinite(record.level) || !Number.isFinite(record.lastAt)) return 0;
  const level = clamp(record.level, 0, 1);
  if (level <= 0) return 0;
  const days = Math.max(0, (tick - record.lastAt) / WORLD.MINUTES_PER_DAY);
  if (!Number.isFinite(days)) return level;
  return clamp(level * Math.pow(2, -days / SKILL.FORGET_HALF_DAYS), 0, 1);
}

/** The multiplier a level gives the yield of its act: 1 for a novice, 1 + YIELD_GAIN at full practice. */
export function skillFactor(level: number): number {
  return 1 + SKILL.YIELD_GAIN * clamp(Number.isFinite(level) ? level : 0, 0, 1);
}

/**
 * Record one act of `task` at `tick`, returning the new list.
 *
 * The level written is the decayed level at this tick plus `GAIN_PER_ACT` of the
 * gap that is left, so a body that has forgotten most of a skill learns back a
 * larger step than one at the edge of what it can do. The list holds one record
 * per task and is kept sorted by task, so the order of the snapshot and the
 * digest does not depend on which act happened first. The input array is not
 * mutated: the caller assigns the result to `Body.skills`.
 */
export function noteSkill(skills: readonly Skill[] | undefined, task: string, tick: number): Skill[] {
  const list = Array.isArray(skills) ? skills : [];
  const current = skillLevel(list, task, tick);
  const gained = clamp(current + SKILL.GAIN_PER_ACT * (1 - current), 0, 1);
  const out = list.map((s) => ({ task: s.task, level: s.level, lastAt: s.lastAt }));
  const existing = out.find((s) => s.task === task);
  if (existing) {
    existing.level = gained;
    existing.lastAt = tick;
  } else {
    out.push({ task, level: gained, lastAt: tick });
  }
  out.sort((a, b) => (a.task < b.task ? -1 : a.task > b.task ? 1 : 0));
  return out;
}

/** The view of every practised act at `tick`, sorted by task — the same order as the state. */
export function skillViews(skills: readonly Skill[] | undefined, tick: number): SkillView[] {
  if (!Array.isArray(skills)) return [];
  const out: SkillView[] = [];
  for (const record of skills) {
    if (!record || typeof record.task !== 'string' || !record.task) continue;
    const level = skillLevel([record], record.task, tick);
    if (!(level > 0)) continue;
    out.push({
      task: record.task,
      level: Math.round(level * 1000) / 1000,
      bonus: Math.round(SKILL.YIELD_GAIN * level * 1000) / 1000,
    });
  }
  return out.sort((a, b) => (a.task < b.task ? -1 : a.task > b.task ? 1 : 0));
}

/**
 * Bring a skill list written by a snapshot up to the current record.
 *
 * A body saved before practice was state has practised nothing: the past is not
 * invented, and the first act it performs is the first record. Entries without
 * a task, a finite level or a finite minute are dropped rather than trusted;
 * levels are clamped into [0,1]; a task listed twice keeps the stronger record
 * (then the later one), and the result is sorted by task so a reload hashes
 * equal to the world that was saved.
 */
export function normalizeSkills(raw: unknown): Skill[] {
  if (!Array.isArray(raw)) return [];
  const best = new Map<string, Skill>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const s = entry as Partial<Skill>;
    if (typeof s.task !== 'string' || !s.task) continue;
    if (typeof s.level !== 'number' || !Number.isFinite(s.level)) continue;
    if (typeof s.lastAt !== 'number' || !Number.isFinite(s.lastAt)) continue;
    const record: Skill = { task: s.task, level: clamp(s.level, 0, 1), lastAt: s.lastAt };
    const held = best.get(record.task);
    if (!held || record.level > held.level || (record.level === held.level && record.lastAt > held.lastAt)) {
      best.set(record.task, record);
    }
  }
  return [...best.values()].sort((a, b) => (a.task < b.task ? -1 : a.task > b.task ? 1 : 0));
}
