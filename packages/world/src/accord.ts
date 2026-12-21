/**
 * The accord between two peoples (S6, issue #27).
 *
 * A `PeopleConflict` records the wrongs two peoples have done each other. An
 * accord is what a mind may do about them: when the wrongs are measured, one
 * body of each people may lay them down and stop sending their own people to
 * work the shared ground while the accord stands. Nothing here is a nation, a
 * law, a religion or a council, and the engine has no word for any of them.
 *
 * The record is generic and measured:
 *
 * - it is opened by a mind outside the tick (`Deliberator.maybeAccord`): with a
 *   model, the model's answer whether to lay the wrongs down; with the gateway
 *   off, the equivalent reflex reads only the measured wrongs (`accordDue`);
 * - its term is physical and the world applies it in the tick: while the record
 *   is open, a place-level grievance between the two peoples sends nobody to
 *   the overlap (`stepConflict`), and the next take of either people on the
 *   other's ground breaks it (`takePress` → `resolveAccord('broken')`);
 * - it closes `kept` when a fortnight passes without a take
 *   (`ACCORD.LIFE_MINUTES`), `ended` when one of the two peoples is no more,
 *   or `broken` on the measured take that ended it — kept, like every record,
 *   so the chronicle and a reload tell the same story.
 */

import { ACCORD } from './params';
import type { PeopleConflict } from './people-conflict';

/** How an accord closed. */
export type AccordResolution = 'kept' | 'broken' | 'ended';

export interface AccordEnd {
  kind: AccordResolution;
  at: number;
  /**
   * The body whose take broke it, or the people still standing when the other
   * was gone; null for an accord that was kept.
   */
  by: string | null;
  /** The measured kcal of the take that broke it; 0 otherwise. */
  kcal: number;
}

/**
 * A record between two distinct peoples that laid their wrongs down.
 *
 * `a` and `b` are the canonical (unordered) pair of people ids. `by` is the
 * body of people `a` that said it for `a`, and `with` the body of people `b`
 * that said it for `b`; when a caller hands the pair the other way round they
 * are swapped with it, so a record always names the same sides the same way.
 */
export interface Accord {
  /** Stable id: the two peoples (canonically ordered) and the minute it opened. */
  id: string;
  /** The people with the smaller id. */
  a: string;
  /** The people with the larger id. */
  b: string;
  /** The simulated minute it opened. */
  since: number;
  /** The minute it closed, or null while it stands. */
  until: number | null;
  /** What the accord stops while it stands: work on the shared ground. */
  term: 'ground';
  /** The `PeopleConflict` record whose wrongs were laid down, when known. */
  wrongs: string | null;
  /** The body that said it for people `a`. */
  by: string | null;
  /** The body that said it for people `b`. */
  with: string | null;
  /** How it closed, or null while it stands. */
  resolved: AccordEnd | null;
}

/** Two different peoples in their canonical (unordered) order. */
function pair(peopleA: string, peopleB: string): [string, string] {
  return peopleA <= peopleB ? [peopleA, peopleB] : [peopleB, peopleA];
}

/** The record id: the two peoples, canonically ordered, and the minute it opened. */
export function accordId(peopleA: string, peopleB: string, since: number): string {
  const [a, b] = pair(peopleA, peopleB);
  return `ac:${a}>${b}:${Math.round(since)}`;
}

/** The open accord between two peoples, in either order, or null. */
export function openAccordBetween(records: readonly Accord[], peopleA: string, peopleB: string): Accord | null {
  for (const record of records) {
    if (record.until !== null) continue;
    if ((record.a === peopleA && record.b === peopleB) || (record.a === peopleB && record.b === peopleA)) {
      return record;
    }
  }
  return null;
}

/** Every accord still standing, in the order they were opened. */
export function openAccords(records: readonly Accord[]): Accord[] {
  return records.filter((record) => record.until === null);
}

/** The most recent accord between two peoples in either order, open or closed, or null. */
export function latestAccordBetween(records: readonly Accord[], peopleA: string, peopleB: string): Accord | null {
  let latest: Accord | null = null;
  for (const record of records) {
    const same = (record.a === peopleA && record.b === peopleB) || (record.a === peopleB && record.b === peopleA);
    if (!same) continue;
    if (!latest || record.since >= latest.since) latest = record;
  }
  return latest;
}

/**
 * The latest accord that bears on a record of wrongs: one made between the two
 * peoples of the record, or one whose `wrongs` is the record itself or a record
 * it carries on (`peopleConflictLineage`). A ground that parted carried its
 * wrongs, and the accord that was broken over them was broken on that minute:
 * asking the same peoples for another accord reads the accord of the wrongs,
 * never only the accord of their new ids.
 */
export function latestAccordOnWrongs(
  records: readonly Accord[],
  wrong: Pick<PeopleConflict, 'a' | 'b'>,
  lineage: readonly string[],
): Accord | null {
  let latest: Accord | null = null;
  for (const record of records) {
    if (!bearsOn(record, wrong, lineage)) continue;
    if (!latest || record.since >= latest.since) latest = record;
  }
  return latest;
}

/** Whether an accord bears on a record of wrongs: the same pair, or its `wrongs` in the lineage. */
function bearsOn(record: Accord, wrong: Pick<PeopleConflict, 'a' | 'b'>, lineage: readonly string[]): boolean {
  const pair = (record.a === wrong.a && record.b === wrong.b) || (record.a === wrong.b && record.b === wrong.a);
  const over = record.wrongs !== null && lineage.includes(record.wrongs);
  return pair || over;
}

/**
 * How many accords over these wrongs were laid down and then broken since the
 * last one that held (`kept`). A kept accord clears the count: peoples that
 * have shown their word holds are offered another at the base retry clock;
 * peoples whose accords keep breaking are asked less and less often.
 */
export function brokenAccordsOn(
  records: readonly Accord[],
  wrong: Pick<PeopleConflict, 'a' | 'b'>,
  lineage: readonly string[],
): number {
  const ordered = records
    .filter((record) => bearsOn(record, wrong, lineage))
    .sort((x, y) => x.since - y.since || (x.id < y.id ? -1 : 1));
  let broken = 0;
  for (const record of ordered) {
    if (record.resolved?.kind === 'kept') broken = 0;
    else if (record.resolved?.kind === 'broken') broken += 1;
  }
  return broken;
}

/**
 * How long after a broken accord the same wrongs wait before they are put to
 * the question again: `ACCORD.RETRY_MINUTES` after the first break, doubled
 * with each further accord over the same wrongs that was laid down and then
 * broken, never past `ACCORD.MAX_RETRY_MINUTES`. A record that keeps breaking
 * is asked on a longer and longer patience, never on the same week forever.
 */
export function accordRetryMinutes(broken: number): number {
  const doublings = Math.max(0, broken - 1);
  return Math.min(ACCORD.RETRY_MINUTES * 2 ** doublings, ACCORD.MAX_RETRY_MINUTES);
}

/**
 * Whether the wrongs of a record stand laid down: the latest accord that bears
 * on them closed `kept` (it held its whole life) and no take between the two
 * peoples has happened since. While it holds, the places stop sending their
 * own to the shared ground and nobody is asked to lay the same wrongs down
 * again until a new take says they are alive.
 */
export function wrongsLaidDown(records: readonly Accord[], wrong: PeopleConflict, lineage: readonly string[]): boolean {
  const latest = latestAccordOnWrongs(records, wrong, lineage);
  if (!latest || latest.until === null || latest.resolved?.kind !== 'kept') return false;
  return wrong.lastWrongAt <= latest.until;
}

/**
 * A record opened by two distinct peoples that laid their wrongs down.
 *
 * The two peoples are stored canonically; when the caller hands them the other
 * way round, the two bodies that said it swap with them so `by` always stands
 * for `a` and `with` for `b`.
 */
export function newAccord(
  peopleA: string,
  peopleB: string,
  tick: number,
  opts: { wrongs?: string | null; by?: string | null; with?: string | null } = {},
): Accord {
  const swap = peopleA > peopleB;
  const [a, b] = pair(peopleA, peopleB);
  const by = opts.by ?? null;
  const withBody = opts.with ?? null;
  return {
    id: accordId(a, b, tick),
    a,
    b,
    since: tick,
    until: null,
    term: 'ground',
    wrongs: opts.wrongs ?? null,
    by: swap ? withBody : by,
    with: swap ? by : withBody,
    resolved: null,
  };
}

/** Close an accord at `tick`; returns false when it was already closed. */
export function resolveAccord(
  record: Accord,
  kind: AccordResolution,
  tick: number,
  by: string | null = null,
  kcal = 0,
): boolean {
  if (record.until !== null) return false;
  record.until = tick;
  record.resolved = { kind, at: tick, by, kcal: Number.isFinite(kcal) && kcal > 0 ? kcal : 0 };
  return true;
}

/**
 * The reflex criterion when no model answers: have the wrongs stood long
 * enough and cost each side enough that laying them down is due?
 *
 * It reads only what the world measured — the minute the record between the
 * two peoples opened, and the kcal each side has lost to the other. The two
 * thresholds are documented parameters (`ACCORD.MIN_MINUTES`,
 * `ACCORD.MIN_LOSS_KCAL`), never magic numbers.
 */
export function accordDue(wrong: Pick<PeopleConflict, 'since' | 'lossA' | 'lossB'>, tick: number): boolean {
  return tick - wrong.since >= ACCORD.MIN_MINUTES
    && wrong.lossA >= ACCORD.MIN_LOSS_KCAL
    && wrong.lossB >= ACCORD.MIN_LOSS_KCAL;
}

/** What the world measured of the wrongs between the two peoples, as a question shows it. */
export interface AccordReading {
  peopleA: string;
  peopleB: string;
  /** Minutes since the first wrong between them. */
  heldForMinutes: number;
  /** Place-level grievances and places the wrongs have spanned. */
  grievances: number;
  places: number;
  /** Takes each people made on the other's ground, and kcal each people lost. */
  takesA: number;
  takesB: number;
  lossA: number;
  lossB: number;
  /** Bodies whose takes counted, and bodies each people holds now. */
  involved: number;
  holdersA: number;
  holdersB: number;
  /** The bodies that would speak for each people. */
  spokesA: { id: string; name: string | null; ageYears: number; sex: string };
  spokesB: { id: string; name: string | null; ageYears: number; sex: string };
}

/**
 * The question asked whether two peoples should lay their wrongs down.
 *
 * It shows only what the world measured — the takes, the losses, the minutes,
 * the places and the bodies standing in each people — and asks for a single
 * yes or no with one short reason. No cultural noun reaches the prompt because
 * the engine has none: what the two peoples make of the accord afterwards is
 * theirs.
 */
export function accordQuestion(ctx: { wrongs: AccordReading; lang: 'it' | 'en' }): { system: string; user: string } {
  const system = [
    'You are the will of two small groups of human beings who live in a world with empty hands: no writing, no books, no calendars.',
    'The two groups have taken food from each other\'s ground and both have lost. You decide, for the two groups together, whether they lay those wrongs down now and stop sending their own people to work the shared ground.',
    'This is only about what is measured: the takes, the calories lost on each side, the minutes since the first wrong, the grounds and the grievances involved, and the people standing in each group.',
    'Do not invent customs, laws, gods, names or reasons beyond the measurements.',
    'Reply with one JSON object and nothing else, exactly in this form:',
    '{"accord":true,"because":"<one short sentence: what in the measurements made you decide so>"}',
  ].join(' ');
  return {
    system,
    user: JSON.stringify({
      the_wrongs: {
        between: [ctx.wrongs.peopleA, ctx.wrongs.peopleB],
        open_for_minutes: ctx.wrongs.heldForMinutes,
        grievances: ctx.wrongs.grievances,
        places: ctx.wrongs.places,
        takes_by_a: ctx.wrongs.takesA,
        takes_by_b: ctx.wrongs.takesB,
        kcal_lost_by_a: ctx.wrongs.lossA,
        kcal_lost_by_b: ctx.wrongs.lossB,
        bodies_involved: ctx.wrongs.involved,
        people_a: {
          id: ctx.wrongs.peopleA,
          holders: ctx.wrongs.holdersA,
          speaking_body: ctx.wrongs.spokesA,
        },
        people_b: {
          id: ctx.wrongs.peopleB,
          holders: ctx.wrongs.holdersB,
          speaking_body: ctx.wrongs.spokesB,
        },
      },
      because_in: ctx.lang === 'it' ? 'italiano' : 'English',
    }),
  };
}

/**
 * Validate the answer to `accordQuestion`.
 *
 * The answer is a yes or no and a short reason; anything without a boolean
 * `accord` is refused as `schema`, exactly as every other model answer is
 * validated before it can move the world.
 */
export function parseAccordAnswer(raw: unknown): { accord: boolean | null; because: string | null; reason: string | null } {
  if (!raw || typeof raw !== 'object') return { accord: null, because: null, reason: 'schema' };
  const obj = raw as Record<string, unknown>;
  if (typeof obj.accord !== 'boolean') return { accord: null, because: null, reason: 'schema' };
  const because = typeof obj.because === 'string' && obj.because.trim()
    ? obj.because.trim().slice(0, 200)
    : null;
  return { accord: obj.accord, because, reason: null };
}

function num(raw: unknown, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
}

/** A record read back from a snapshot: the past is not invented, bad records are dropped. */
export function normalizeAccord(raw: unknown): Accord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id) return null;
  if (typeof r.a !== 'string' || !r.a || typeof r.b !== 'string' || !r.b) return null;
  if (r.a === r.b) return null;
  if (typeof r.since !== 'number' || !Number.isFinite(r.since)) return null;
  let a = r.a;
  let b = r.b;
  let by = typeof r.by === 'string' ? r.by : null;
  let withBody = typeof r.with === 'string' ? r.with : null;
  if (a > b) {
    [a, b] = [b, a];
    [by, withBody] = [withBody, by];
  }
  const resolvedRaw = r.resolved as Record<string, unknown> | null | undefined;
  let resolved: AccordEnd | null = null;
  if (resolvedRaw && typeof resolvedRaw === 'object'
    && (resolvedRaw.kind === 'kept' || resolvedRaw.kind === 'broken' || resolvedRaw.kind === 'ended')) {
    resolved = {
      kind: resolvedRaw.kind,
      at: num(resolvedRaw.at, r.since),
      by: typeof resolvedRaw.by === 'string' ? resolvedRaw.by : null,
      kcal: num(resolvedRaw.kcal, 0),
    };
  }
  return {
    id: r.id,
    a,
    b,
    since: r.since,
    until: typeof r.until === 'number' && Number.isFinite(r.until) ? r.until : null,
    term: 'ground',
    wrongs: typeof r.wrongs === 'string' ? r.wrongs : null,
    by,
    with: withBody,
    resolved,
  };
}
