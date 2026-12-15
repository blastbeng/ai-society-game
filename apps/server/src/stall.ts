import { tickIntervalMs } from './sim';

/**
 * A world that answers but does not move.
 *
 * The tick is the only thing that says a world is alive. The host probe
 * (`scripts/host/world-watch.sh`) reads `/api/health`, and a process whose event
 * loop is wedged stops answering it — but a process whose *ticker* has stopped
 * while the event loop still serves requests looks perfectly healthy from
 * outside: the same tick over and over, a chronicle that never grows, and a
 * screen that shows a frozen world while nobody is told (declared as a limit in
 * `docs/status.md`, filed as issue #20 on 2026-12-15).
 *
 * This file is the missing half: it holds the **age of the last advance**, in
 * real time, and it says so once per episode.
 *
 * Three things it must not do, each one measured on this deployment:
 *
 * - **not alarm on a paused world** — a pause is legitimate state and the admin
 *   may hold it for hours. While the world is paused the watch is *anchored to
 *   the present*, so the first seconds after a resume are not "an hour without a
 *   tick";
 * - **not alarm on a slow save** — a snapshot writes the hot state whole, and a
 *   backup freezes the database with `VACUUM INTO`. The threshold is a real
 *   number of seconds, far above a save (the default is 60 s against a 250 ms
 *   cadence), and it is a parameter, not a magic constant;
 * - **not alarm twice** — one line per episode (`check` reports `stalled` once,
 *   then says nothing until the tick moves, and then reports `recovered`).
 *
 * It is real-time bookkeeping of the *process*, and it is deliberately **not**
 * simulation state: it never enters the snapshot, the digest or a reply the
 * simulation reads, because the world's clock is simulated time and a wall clock
 * in the world would break a replay (§"Determinism, LLM, replay").
 */
export interface StallOptions {
  /**
   * Real seconds an unpaused world may hold the same tick before it counts as
   * stalled. Default `STALL.DEFAULT_SECONDS` (60), i.e. 240 cadences: a save, a
   * backup and a garbage collection all fit inside it with room to spare.
   */
  seconds: number;
  /** Real milliseconds between two looks at the clock. */
  checkMs: number;
  /** The world's tick cadence, for a view that can be read against it. */
  cadenceMs: number;
}

/** The numbers of the watch, in one place, so no threshold is hidden in a caller. */
export const STALL = {
  /** The default: an unpaused world that has not moved for a minute is stuck. */
  DEFAULT_SECONDS: 60,
  /** Below a few seconds any threshold would alarm on the cadence itself. */
  MIN_SECONDS: 5,
  /** A day: a threshold longer than this detects nothing worth detecting. */
  MAX_SECONDS: 86_400,
  /** How often the watch looks, and how quickly an episode is noticed. */
  CHECK_MS: 5_000,
} as const;

/**
 * The watch's parameters, read from the deployment's environment.
 *
 * `WORLD_STALL_SECONDS` is the one knob, clamped to `[MIN_SECONDS,
 * MAX_SECONDS]`: a value outside the range is a typo, and answering it with the
 * nearest usable number is better than a watch that never speaks or one that
 * speaks about the tick cadence. Documented in `docs/configuration.md`.
 */
export function stallOptions(env: NodeJS.ProcessEnv = process.env, cadenceMs = tickIntervalMs()): StallOptions {
  const raw = Number(env.WORLD_STALL_SECONDS);
  const seconds = Number.isFinite(raw) && raw > 0
    ? Math.min(STALL.MAX_SECONDS, Math.max(STALL.MIN_SECONDS, raw))
    : STALL.DEFAULT_SECONDS;
  return {
    seconds,
    checkMs: Math.min(STALL.CHECK_MS, Math.max(1_000, Math.round((seconds * 1000) / 4))),
    cadenceMs,
  };
}

/** What the world is doing, as the watch needs to know it. */
export interface StallLive {
  /** A paused world is stopped on purpose: it is not stalled. */
  paused: boolean;
}

/** What `/api/status` answers about the world's progress. */
export interface StallView {
  /** The tick cadence the age is read against. */
  cadenceMs: number;
  /** How long a tick may hold before the world counts as stalled. */
  thresholdSeconds: number;
  /** Real seconds since the tick last moved. Zero while the world is paused. */
  unmovedSeconds: number;
  /** True when the world is unpaused and has not moved for the threshold. */
  stalled: boolean;
}

/** What the watch decided to say, or null when there is nothing to say. */
export type StallEpisode = 'stalled' | 'recovered';

/** One world as a sweep sees it: its name, whether it is paused, and its watch. */
export interface StallWorld {
  id: string;
  paused: boolean;
  watch: StallWatch;
}

/** The lines a sweep may write — the server's logger, narrowed to what it needs. */
export interface StallLog {
  warn: (line: string) => void;
  info: (line: string) => void;
}

/**
 * One pass over the worlds: what to say about each, said once per episode.
 *
 * It is a plain function of what it is given — the worlds, a logger and the real
 * time — so the whole rule is testable without a server, a timer or a wait: a
 * sweep is one look at the clock, and an hour of a stalled world is a number. The
 * server's interval calls it, and nothing else in the process reads a stall
 * clock. `paused` is honoured here and not only in `check`, so a sweep can never
 * announce a world somebody stopped on purpose.
 */
export function sweepStalls(worlds: Iterable<StallWorld>, log: StallLog, nowMs: number = Date.now()): void {
  for (const world of worlds) {
    const episode = world.watch.check(nowMs, { paused: world.paused });
    if (episode === 'stalled') {
      const held = world.watch.view(nowMs, { paused: world.paused }).unmovedSeconds;
      log.warn(`[world] ${world.id} is not advancing: tick ${world.watch.lastTick} held for ${Math.round(held)} s (threshold ${world.watch.thresholdSeconds} s)`);
    } else if (episode === 'recovered') {
      log.info(`[world] ${world.id} is advancing again: tick ${world.watch.lastTick}`);
    }
  }
}

/**
 * The age of the last advance of one world, and the episode it is in.
 *
 * The watch is fed by the tick itself (`note`, once per advance) and read by
 * whoever asks: the status endpoint (`view`) and the process's own check
 * (`check`). Every method takes the real time as an argument, so a test can
 * drive minutes of a clock without waiting for them.
 */
export class StallWatch {
  private tick = 0;
  private atMs: number;
  /** True between the line that says "stalled" and the one that says "moving again". */
  private announced = false;

  constructor(private readonly opts: StallOptions, nowMs: number = Date.now()) {
    this.atMs = nowMs;
  }

  /** Record an advance: this tick was reached, at this real instant. */
  note(tick: number, nowMs: number = Date.now()): void {
    this.tick = tick;
    this.atMs = nowMs;
  }

  /**
   * How long the world has held this tick, and whether that is a stall.
   *
   * A paused world is anchored to the present on every look, so the watch never
   * carries an age across a pause: the pause is not the world standing still, it
   * is the world not being asked to move.
   */
  view(nowMs: number = Date.now(), live: StallLive = { paused: false }): StallView {
    if (live.paused) {
      this.atMs = nowMs;
      this.announced = false;
      return { cadenceMs: this.opts.cadenceMs, thresholdSeconds: this.opts.seconds, unmovedSeconds: 0, stalled: false };
    }
    const unmovedMs = Math.max(0, nowMs - this.atMs);
    return {
      cadenceMs: this.opts.cadenceMs,
      thresholdSeconds: this.opts.seconds,
      unmovedSeconds: unmovedMs / 1000,
      stalled: unmovedMs >= this.opts.seconds * 1000,
    };
  }

  /** The tick the watch last saw. It is what the line about a stall can quote. */
  get lastTick(): number {
    return this.tick;
  }

  /** The threshold in force, so a line about a stall can quote what it broke. */
  get thresholdSeconds(): number {
    return this.opts.seconds;
  }

  /**
   * What to say now, or null.
   *
   * `stalled` once per episode, `recovered` once when the tick moves again after
   * a stall; nothing in between, and nothing for a world that never stopped.
   */
  check(nowMs: number = Date.now(), live: StallLive = { paused: false }): StallEpisode | null {
    const view = this.view(nowMs, live);
    if (view.stalled) {
      if (this.announced) return null;
      this.announced = true;
      return 'stalled';
    }
    if (!this.announced) return null;
    this.announced = false;
    return 'recovered';
  }
}
