/**
 * The frame rate of the game — one cap for the whole client.
 *
 * The world is simulated on the server and drawn here, so the frame rate is a
 * property of the machine the player is on, not of the world: it is theirs to
 * choose, and it is the only performance knob the game ships. The constitution
 * spends budgets on rendering and never on the simulated state (§"Performance
 * without losing content"), and this is where that is paid for: a lower cap
 * draws the same world fewer times, it never draws a smaller or emptier one.
 *
 * The default is 30, not the display's maximum. The reference host is a
 * Raspberry Pi 5, and a full isometric scene — tiles, shadows, canopy, weather,
 * the light of the hour — at 60 fps is what makes that machine stutter and run
 * hot. Thirty frames of a coherent world beat sixty frames of a stuttering one,
 * and a player on a desktop can ask for 144 or for no limit at all.
 *
 * One cap governs everything that moves on screen:
 * - the map: the PixiJS ticker's `maxFPS` (0 is its "no limit"), set by
 *   `WorldEngine.setMaxFPS`;
 * - the DOM overlays pinned to the map (the badges over the heads, the speech
 *   bubbles), which run their own `requestAnimationFrame` loop and would
 *   otherwise write positions 144 times a second against a camera that moved
 *   30 — `createFrameGate` is what keeps them in step.
 *
 * The cap never touches the simulation. The clock and every animation advance
 * on elapsed time (`ticker.deltaMS`, `performance.now()`, the time-based follow
 * camera in `follow.ts`), so the world runs at exactly the same speed at 30 as
 * at 144; only the number of times it is drawn changes.
 */
export type FpsChoice = 30 | 60 | 90 | 120 | 144 | 'unlimited';

/** What the game draws at until the player says otherwise. */
export const FPS_DEFAULT: FpsChoice = 30;

/**
 * The rungs the settings offer. 30 is first because it is the default, and the
 * dropdown marks the default as the selected rung: a default outside this list
 * would render a control with nothing chosen.
 */
export const FPS_CHOICES: readonly FpsChoice[] = [30, 60, 90, 120, 144, 'unlimited'];

/** The key the choice is remembered under, alongside `ais.lang` and `ais.theme`. */
export const FPS_STORAGE_KEY = 'ais.fps';

/** Frames per second. `unlimited` asks for as many as the machine can draw. */
export function fpsValue(choice: FpsChoice): number {
  return choice === 'unlimited' ? Number.POSITIVE_INFINITY : choice;
}

/**
 * What `Ticker.maxFPS` must be set to: PixiJS reads 0 as "no limit", and a cap
 * below one frame a second is not a cap the ticker can honour.
 */
export function tickerMaxFPS(fps: number): number {
  return Number.isFinite(fps) && fps > 0 ? Math.max(1, Math.round(fps)) : 0;
}

/** The shortest interval between two frames of a DOM overlay, in ms; 0 is no limit. */
export function frameIntervalMs(choice: FpsChoice): number {
  return choice === 'unlimited' ? 0 : 1000 / choice;
}

/**
 * A remembered value is only honoured when it is one of the rungs. A preference
 * written by an older build, a tampered `localStorage` or a half-typed string
 * falls back to the default rather than to a number nobody offered.
 */
export function parseFps(raw: string | null): FpsChoice | null {
  if (!raw) return null;
  for (const rung of FPS_CHOICES) {
    if (String(rung) === raw.trim()) return rung;
  }
  return null;
}

/** How a rung reads in the dropdown; `unlimited` needs the player's language. */
export function fpsLabel(choice: FpsChoice, unlimitedLabel: string): string {
  return choice === 'unlimited' ? unlimitedLabel : `${choice} fps`;
}

/** The cap in force. One holder, so the map and the overlays cannot disagree. */
let current: FpsChoice = FPS_DEFAULT;

export function setGameFps(choice: FpsChoice): void {
  current = choice;
}

export function gameFps(): FpsChoice {
  return current;
}

/**
 * How far short of the interval a frame may fall and still count as the next
 * one, in ms.
 *
 * A 30 fps cap on a 60 Hz display means every second animation frame, and the
 * two intervals are the same number computed two ways — `2 × 1000/60` can land a
 * few ulps *below* `1000/30`, so a strict `>=` drops to every third frame and the
 * map quietly runs at 20 fps. The tolerance is half a millisecond: far below half
 * of the shortest rung's interval (1000/144/2 ≈ 3.5 ms), so no frame is ever let
 * through early, and far above the arithmetic error it exists to absorb.
 */
const FRAME_GATE_EPSILON_MS = 0.5;

export interface FrameGate {
  /** True when this frame is the map's: called once per animation frame. */
  due(now?: number): boolean;
}

/**
 * A throttle for one loop. Each loop keeps its own last frame, so two overlays
 * cannot take each other's frames; the interval is read on every call, so a
 * change in the settings reaches a loop already running.
 */
export function createFrameGate(): FrameGate {
  let last = Number.NEGATIVE_INFINITY;
  return {
    due(now?: number): boolean {
      const at = now ?? (typeof performance === 'undefined' ? Date.now() : performance.now());
      const step = frameIntervalMs(current);
      if (step <= 0) {
        last = at;
        return true;
      }
      if (at - last >= step - FRAME_GATE_EPSILON_MS) {
        last = at;
        return true;
      }
      return false;
    },
  };
}

export interface FrameMeter {
  /** Called once per *executed* frame, with that frame's own clock. */
  mark(now: number): void;
  /** Frames per second over the last closed window; 0 before it closes or after a stall. */
  value(now: number): number;
}

/**
 * What the map is really drawing, counted on the frames themselves.
 *
 * Pixi's `Ticker.FPS` is `1000 / elapsedMS`, and `elapsedMS` is written on the
 * animation frames the cap **skips** — so a map capped at 30 reports 60 to
 * anything that asks between two drawn frames. A measurement that can exceed the
 * limit it is measuring is not a measurement: this meter counts the frames that
 * were actually drawn, so `measured / allowed` may read `29 / 30` and can never
 * read `60 / 30`.
 *
 * The window closes once a second (the granularity the number is read at), and a
 * map that stops drawing decays to 0 instead of holding a rate nobody has.
 */
export function createFrameMeter(windowMs = 1000): FrameMeter {
  let start = Number.NaN;
  let last = Number.NaN;
  let count = 0;
  let fps = 0;
  return {
    mark(now: number): void {
      if (Number.isNaN(start)) {
        start = now;
        last = now;
        count = 1;
        return;
      }
      count += 1;
      last = now;
      const span = now - start;
      if (span >= windowMs) {
        // The mark that opens a window is the zero of the next one, so `count − 1`
        // is the number of intervals the span really covers.
        fps = ((count - 1) * 1000) / span;
        start = now;
        count = 1;
      }
    },
    value(now: number): number {
      if (Number.isNaN(start)) return 0;
      if (now - last > windowMs * 2) return 0;
      return fps;
    },
  };
}
