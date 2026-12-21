import type { EventRow } from './db';

/**
 * The world's own eras (S7, issue #13).
 *
 * Nothing here is authored: there is no calendar of named ages, no threshold
 * written into the engine and no cultural word in the document. An era is read
 * off the world's own record — the chronicle the deterministic tick wrote — and
 * its label is composed of what the world itself did while that era was open:
 * how deep the lineage of its people had reached, how many were born and died,
 * how many ideas first appeared, how many were lost and brought back, how many
 * places were founded and how many groups of people came apart.
 *
 * **What opens an era.** A new era opens the first minute a new generation is
 * born into the world: a child whose own parent was already born into the
 * world (lineage depth 1), then a child of that child (depth 2), and so on.
 * The first era is the band the world began with (depth 0). The boundary is
 * therefore produced by the lives themselves — no fixed number of years, no
 * written calendar — and it is deterministic: the same birth record folds into
 * the same eras on every read and on every replay.
 *
 * **What the label counts, per era.** `generation` is the lineage depth the
 * era opened at; `births` and `deaths` are the recorded lives lost and begun;
 * `ideas` is the number of distinct ideas whose first appearance in the record
 * falls in the era; `ideasLost` is the number of times an idea lost its last
 * living holder in the record (forgotten or dead); `ideasRediscovered` is the
 * number of times the world recorded a return of an idea it had lost;
 * `placesFounded` is the number of grounds taken (`camp` `taken`);
 * `peoplesFounded` is the number of groups of people that came apart
 * (`people` `split`). Every number is a count of rows the world wrote.
 *
 * The document has one fixed schema (`ais-era-history/1`) so two runs compare
 * field by field. The chronicle is never cut: the reader walks it in pages of
 * `ERA_SCAN_PAGE` rows and keeps only the compact marks it needs to rebuild
 * lineage depth and idea holders. Memory is linear in the recorded generations,
 * lives and ideas — the world's own history — never in a page of the rows.
 */

export const ERA_KINDS = ['birth', 'death', 'technique', 'camp', 'people'] as const;

export type EraKind = (typeof ERA_KINDS)[number];

const ERA_KIND_SET: ReadonlySet<string> = new Set(ERA_KINDS);

export function isEraKind(kind: string): kind is EraKind {
  return ERA_KIND_SET.has(kind);
}

/** Rows one internal read of the era fold takes at a time (a page, never a cap). */
export const ERA_SCAN_PAGE = 500;

/** What one era's label says: only counts of what the world itself recorded. */
export interface EraLabel {
  /** Lineage depth the era opened at: 0 is the band the world began with. */
  generation: number;
  births: number;
  deaths: number;
  /** Distinct ideas whose first appearance in the record falls in this era. */
  ideas: number;
  /** Ideas that lost their last living holder in the record (forgotten or dead). */
  ideasLost: number;
  /** Returns of an idea the world had recorded as lost. */
  ideasRediscovered: number;
  /** Grounds taken in this era (`camp` `taken`). */
  placesFounded: number;
  /** Groups of people that came apart in this era (`people` `split`). */
  peoplesFounded: number;
}

export interface EraTotals {
  births: number;
  deaths: number;
  ideas: number;
  ideasLost: number;
  ideasRediscovered: number;
  placesFounded: number;
  peoplesFounded: number;
}

export interface EraRecord {
  /** 1-based position in the world's history. */
  index: number;
  /** Minute the era opened (0 for the band the world began with). */
  since: number;
  /** Minute the next generation first appeared, or null while the era is open. */
  until: number | null;
  /** Closed: `until - since`. Open: the reading tick minus `since` (so far). */
  minutes: number;
  open: boolean;
  label: EraLabel;
}

export interface EraHistory {
  format: 'ais-era-history/1';
  provenance: {
    world: string;
    seed: number;
    source: 'chronicle';
    kinds: readonly EraKind[];
    tick: number;
    firstTick: number | null;
    lastTick: number | null;
    minutes: number;
  };
  eras: EraRecord[];
  totals: EraTotals;
  /** Deepest lineage depth the record has seen (0 = only the founding band). */
  deepestGeneration: number;
}

export interface EraHistoryEvent {
  id: number;
  tick: number;
  kind: EraKind | string;
  data: unknown;
}

/** What the fold needs from a store: one page of events of the named kinds. */
export interface EraEventSource {
  pageEventsOfKinds(
    worldId: string,
    kinds: readonly string[],
    opts?: { before?: number | null; limit?: number },
  ): EventRow[];
}

const round = (value: number, digits: number): number => {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
};

function parseData(value: string | unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return {};
  }
}

function dataObject(data: unknown): Record<string, unknown> {
  const parsed = parseData(data);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  return {};
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** One chronicle row as the era fold carries it: the data parsed, the row's own id kept. */
export function eraEventView(row: EventRow): EraHistoryEvent {
  return {
    id: row.id,
    tick: row.tick,
    kind: row.kind,
    data: parseData(row.data),
  };
}

interface BirthMark {
  child: string;
  mother: string | null;
  father: string | null;
  tick: number;
}

interface IdeaMark {
  tick: number;
  id: number;
  /** `acquire` covers invented, learned and rediscovered; `forget` is one holder letting go. */
  op: 'acquire' | 'forget';
  signature: string;
  bodyId: string;
}

interface DeathMark {
  tick: number;
  id: number;
  bodyId: string;
}

type TrackMark =
  | { tick: number; id: number; op: 'acquire'; signature: string; bodyId: string }
  | { tick: number; id: number; op: 'forget'; signature: string; bodyId: string }
  | { tick: number; id: number; op: 'die'; bodyId: string };

function emptyLabel(generation: number): EraLabel {
  return {
    generation,
    births: 0,
    deaths: 0,
    ideas: 0,
    ideasLost: 0,
    ideasRediscovered: 0,
    placesFounded: 0,
    peoplesFounded: 0,
  };
}

function emptyTotals(): EraTotals {
  return {
    births: 0,
    deaths: 0,
    ideas: 0,
    ideasLost: 0,
    ideasRediscovered: 0,
    placesFounded: 0,
    peoplesFounded: 0,
  };
}

/** The compact marks one fold keeps while the pages of the chronicle pass through it. */
class EraAccumulator {
  private births = new Map<string, BirthMark>();
  private birthTicks: number[] = [];
  private deathTicks: number[] = [];
  private ideaMarks: IdeaMark[] = [];
  private deathMarks: DeathMark[] = [];
  private firstIdeaTick = new Map<string, number>();
  private rediscoverTicks: number[] = [];
  private placeTicks: number[] = [];
  private peopleTicks: number[] = [];
  private firstTick: number | null = null;
  private lastTick: number | null = null;

  add(event: EraHistoryEvent): void {
    if (!isEraKind(event.kind)) return;
    const tick = event.tick;
    if (this.firstTick === null || tick < this.firstTick) this.firstTick = tick;
    if (this.lastTick === null || tick > this.lastTick) this.lastTick = tick;
    const data = dataObject(event.data);
    switch (event.kind) {
      case 'birth': {
        const child = str(data.bodyId);
        const mother = str(data.motherId) || null;
        const father = str(data.fatherId) || null;
        this.birthTicks.push(tick);
        if (child) this.births.set(child, { child, mother, father, tick });
        break;
      }
      case 'death': {
        this.deathTicks.push(tick);
        const bodyId = str(data.bodyId);
        if (bodyId) this.deathMarks.push({ tick, id: event.id, bodyId });
        break;
      }
      case 'technique': {
        const signature = str(data.signature);
        if (!signature) break;
        const state = str(data.state);
        const bodyId = str(data.bodyId);
        if (state === 'invented' || state === 'learned' || state === 'rediscovered') {
          const prev = this.firstIdeaTick.get(signature);
          if (prev === undefined || tick < prev) this.firstIdeaTick.set(signature, tick);
          if (state === 'rediscovered') this.rediscoverTicks.push(tick);
          if (bodyId) this.ideaMarks.push({ tick, id: event.id, op: 'acquire', signature, bodyId });
        } else if (state === 'forgotten' && bodyId) {
          this.ideaMarks.push({ tick, id: event.id, op: 'forget', signature, bodyId });
        }
        break;
      }
      case 'camp': {
        if (str(data.phase) === 'taken') this.placeTicks.push(tick);
        break;
      }
      case 'people': {
        const phase = str(data.phase);
        if (phase === 'split' || phase === 'born') this.peopleTicks.push(tick);
        break;
      }
    }
  }

  finish(meta: { world: string; seed: number; tick: number }): EraHistory {
    // 1. Lineage depth of every recorded birth. A parent the record never
    //    recorded as born is one of the people the world began with (depth 0);
    //    a child is one generation past the deepest of its two parents.
    const depthMemo = new Map<string, number>();
    const visiting = new Set<string>();
    const depthOf = (id: string): number => {
      const known = depthMemo.get(id);
      if (known !== undefined) return known;
      const birth = this.births.get(id);
      if (!birth || visiting.has(id)) return 0;
      visiting.add(id);
      const mother = birth.mother ? depthOf(birth.mother) : 0;
      const father = birth.father ? depthOf(birth.father) : 0;
      visiting.delete(id);
      const depth = 1 + Math.max(mother, father);
      depthMemo.set(id, depth);
      return depth;
    };

    const firstOfDepth = new Map<number, number>();
    for (const birth of this.births.values()) {
      const depth = depthOf(birth.child);
      const previous = firstOfDepth.get(depth);
      if (previous === undefined || birth.tick < previous) firstOfDepth.set(depth, birth.tick);
    }
    let deepestGeneration = 0;
    for (const depth of firstOfDepth.keys()) {
      if (depth > deepestGeneration) deepestGeneration = depth;
    }

    // 2. Openings: the founding band, then one per generation that came to be.
    const openings: Array<{ generation: number; since: number }> = [{ generation: 0, since: 0 }];
    for (let depth = 1; depth <= deepestGeneration; depth++) {
      const since = firstOfDepth.get(depth);
      if (since === undefined) break;
      openings.push({ generation: depth, since });
    }
    // The record is written in order, so the openings are already increasing;
    // sorting keeps a malformed record from producing overlapping eras.
    openings.sort((a, b) => a.since - b.since || a.generation - b.generation);

    const labels = openings.map((opening) => emptyLabel(opening.generation));
    const eraAt = (tick: number): number => {
      let index = 0;
      for (let i = 1; i < openings.length; i++) {
        if (tick >= openings[i].since) index = i;
      }
      return index;
    };
    const bump = (ticks: readonly number[], field: Exclude<keyof EraLabel, 'generation'>): void => {
      for (const tick of ticks) labels[eraAt(tick)][field] += 1;
    };

    bump(this.birthTicks, 'births');
    bump(this.deathTicks, 'deaths');
    bump(this.rediscoverTicks, 'ideasRediscovered');
    bump(this.placeTicks, 'placesFounded');
    bump(this.peopleTicks, 'peoplesFounded');
    for (const tick of this.firstIdeaTick.values()) labels[eraAt(tick)].ideas += 1;

    // 3. Who held each idea, walked forward in the record's own order: an idea
    //    is lost the minute its last living holder lets go of it — by
    //    forgetting or by dying — and never while somebody still holds it.
    const track: TrackMark[] = [
      ...this.ideaMarks.map((mark): TrackMark => mark.op === 'acquire'
        ? { tick: mark.tick, id: mark.id, op: 'acquire', signature: mark.signature, bodyId: mark.bodyId }
        : { tick: mark.tick, id: mark.id, op: 'forget', signature: mark.signature, bodyId: mark.bodyId }),
      ...this.deathMarks.map((mark): TrackMark => ({
        tick: mark.tick, id: mark.id, op: 'die', bodyId: mark.bodyId,
      })),
    ];
    track.sort((a, b) => a.tick - b.tick || a.id - b.id);
    const holders = new Map<string, Set<string>>();
    const heldBy = new Map<string, Set<string>>();
    const removeHolder = (signature: string, bodyId: string, tick: number): void => {
      const set = holders.get(signature);
      if (!set || !set.delete(bodyId)) return;
      heldBy.get(bodyId)?.delete(signature);
      if (set.size === 0) {
        holders.delete(signature);
        labels[eraAt(tick)].ideasLost += 1;
      }
    };
    for (const mark of track) {
      if (mark.op === 'acquire') {
        let set = holders.get(mark.signature);
        if (!set) {
          set = new Set<string>();
          holders.set(mark.signature, set);
        }
        set.add(mark.bodyId);
        let mine = heldBy.get(mark.bodyId);
        if (!mine) {
          mine = new Set<string>();
          heldBy.set(mark.bodyId, mine);
        }
        mine.add(mark.signature);
      } else if (mark.op === 'forget') {
        removeHolder(mark.signature, mark.bodyId, mark.tick);
      } else {
        const mine = heldBy.get(mark.bodyId);
        if (!mine) continue;
        for (const signature of [...mine]) removeHolder(signature, mark.bodyId, mark.tick);
        heldBy.delete(mark.bodyId);
      }
    }

    // 4. The eras themselves, each closed by the next generation's first minute.
    const eras: EraRecord[] = openings.map((opening, i) => {
      const next = openings[i + 1];
      const until = next ? next.since : null;
      const minutes = until !== null ? Math.max(0, until - opening.since) : Math.max(0, meta.tick - opening.since);
      return {
        index: i + 1,
        since: opening.since,
        until,
        minutes: round(minutes, 3),
        open: until === null,
        label: labels[i],
      };
    });

    const totals = emptyTotals();
    for (const label of labels) {
      totals.births += label.births;
      totals.deaths += label.deaths;
      totals.ideas += label.ideas;
      totals.ideasLost += label.ideasLost;
      totals.ideasRediscovered += label.ideasRediscovered;
      totals.placesFounded += label.placesFounded;
      totals.peoplesFounded += label.peoplesFounded;
    }

    const spanMinutes = this.firstTick !== null && this.lastTick !== null
      ? round(this.lastTick - this.firstTick, 3)
      : 0;
    return {
      format: 'ais-era-history/1',
      provenance: {
        world: meta.world,
        seed: meta.seed,
        source: 'chronicle',
        kinds: [...ERA_KINDS],
        tick: meta.tick,
        firstTick: this.firstTick,
        lastTick: this.lastTick,
        minutes: spanMinutes,
      },
      eras,
      totals,
      deepestGeneration: openings.reduce((max, opening) => Math.max(max, opening.generation), 0),
    };
  }
}

/** The export document of an in-memory list of chronicle events (tests and scripts). */
export function buildEraHistory(
  events: readonly EraHistoryEvent[],
  meta: { world: string; seed: number; tick: number },
): EraHistory {
  const acc = new EraAccumulator();
  for (const event of events) acc.add(event);
  return acc.finish(meta);
}

/**
 * Fold the whole era history of one world out of its store.
 *
 * The chronicle is never cut: this reads it in pages of `ERA_SCAN_PAGE` rows,
 * newest first, with the chronicle's own cursor, and keeps only the compact
 * marks the fold needs. A page is a read budget; the eras are not capped.
 */
export function eraHistoryOfStore(
  store: EraEventSource,
  meta: { world: string; seed: number; tick: number },
): EraHistory {
  const acc = new EraAccumulator();
  let before: number | null = null;
  for (;;) {
    const rows = store.pageEventsOfKinds(meta.world, ERA_KINDS, { before, limit: ERA_SCAN_PAGE });
    if (rows.length === 0) break;
    for (const row of rows) acc.add(eraEventView(row));
    before = rows[rows.length - 1].id;
    if (rows.length < ERA_SCAN_PAGE) break;
  }
  return acc.finish(meta);
}
