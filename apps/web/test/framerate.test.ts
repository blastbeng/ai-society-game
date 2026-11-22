import { describe, expect, it } from 'vitest';
import {
  FPS_CHOICES,
  FPS_DEFAULT,
  FPS_STORAGE_KEY,
  createFrameGate,
  frameIntervalMs,
  fpsLabel,
  fpsValue,
  gameFps,
  parseFps,
  setGameFps,
  tickerMaxFPS,
} from '../src/render/framerate';

/**
 * The frame rate the game draws at.
 *
 * One number governs the whole client — the map's sprite pipeline and the DOM
 * overlays that follow it — and it is the player's to choose. What is tested
 * here is the ladder and its wiring, not the machine's speed: a cap is a
 * property of the code, so it is asserted against the code and only measured on
 * a screen.
 */
describe('the frame rate ladder', () => {
  it('offers exactly the documented rungs, and 30 is the default', () => {
    expect([...FPS_CHOICES]).toEqual([30, 60, 90, 120, 144, 'unlimited']);
    expect(FPS_DEFAULT).toBe(30);
    // The dropdown marks the default as selected, so the default has to be the
    // rung the ladder starts on — a default outside the ladder would render a
    // control with nothing selected.
    expect(FPS_CHOICES[0]).toBe(FPS_DEFAULT);
  });

  it('is a ladder of whole frame rates, plus one rung with no limit', () => {
    for (const rung of FPS_CHOICES) {
      if (rung === 'unlimited') continue;
      expect(Number.isInteger(rung)).toBe(true);
      expect(rung).toBeGreaterThan(0);
    }
    expect(FPS_CHOICES.filter((r) => r === 'unlimited')).toHaveLength(1);
  });

  it('asks PixiJS for the limit in the units the ticker understands', () => {
    // `Ticker.maxFPS` is the documented cap, and 0 is its "no limit".
    expect(tickerMaxFPS(30)).toBe(30);
    expect(tickerMaxFPS(60)).toBe(60);
    expect(tickerMaxFPS(144)).toBe(144);
    expect(tickerMaxFPS(fpsValue('unlimited'))).toBe(0);
    // A cap is never asked for below one frame a second, and never negative.
    expect(tickerMaxFPS(0)).toBe(0);
    expect(tickerMaxFPS(-5)).toBe(0);
    expect(tickerMaxFPS(59.6)).toBe(60);
  });

  it('converts a rung into the interval a DOM overlay must keep', () => {
    expect(frameIntervalMs(30)).toBeCloseTo(1000 / 30, 6);
    expect(frameIntervalMs(144)).toBeCloseTo(1000 / 144, 6);
    expect(frameIntervalMs('unlimited')).toBe(0);
  });

  it('names each rung the way the dropdown shows it', () => {
    expect(fpsLabel(60, 'Unlimited')).toBe('60 fps');
    expect(fpsLabel('unlimited', 'Illimitato')).toBe('Illimitato');
  });

  it('keeps the stored value honest', () => {
    expect(FPS_STORAGE_KEY).toBe('ais.fps');
    expect(parseFps('90')).toBe(90);
    expect(parseFps('unlimited')).toBe('unlimited');
    // Anything else is not a rung: the default wins over a corrupt preference.
    expect(parseFps(null)).toBeNull();
    expect(parseFps('')).toBeNull();
    expect(parseFps('45')).toBeNull();
    expect(parseFps('0')).toBeNull();
    expect(parseFps('-30')).toBeNull();
    expect(parseFps('Infinity')).toBeNull();
    expect(parseFps('sixty')).toBeNull();
  });
});

/**
 * The overlays that follow the map run their own animation-frame loop. They are
 * gated to the same cap, so the badges and the bubbles move exactly as often as
 * the camera they are pinned to — and the gate follows the cap when the player
 * changes it, without being rebuilt.
 */
describe('the gate on the overlay loops', () => {
  it('lets one frame through per interval at the default 30', () => {
    setGameFps(FPS_DEFAULT);
    const gate = createFrameGate();
    const fired: number[] = [];
    // A 100 fps stream of animation frames over 120 ms: a 30 fps cap lets three
    // of them through, and they are spaced by the interval and never by more
    // than twice it — a loop that starves itself reads as a stalled world.
    const step = frameIntervalMs(FPS_DEFAULT);
    for (let i = 0; i < 12; i++) {
      const now = i * 10;
      if (gate.due(now)) fired.push(now);
    }
    expect(fired).toEqual([0, 40, 80]);
    for (let i = 1; i < fired.length; i++) {
      expect(fired[i] - fired[i - 1]).toBeGreaterThanOrEqual(step);
      expect(fired[i] - fired[i - 1]).toBeLessThan(step * 2);
    }
  });

  it('lets every frame through when the cap is unlimited', () => {
    setGameFps('unlimited');
    const gate = createFrameGate();
    let count = 0;
    for (let i = 0; i < 12; i++) if (gate.due(i * (1000 / 144))) count++;
    expect(count).toBe(12);
    setGameFps(FPS_DEFAULT);
    expect(gameFps()).toBe(30);
  });

  it('follows a change of cap on the next frame, on a gate already running', () => {
    setGameFps(FPS_DEFAULT);
    const gate = createFrameGate();
    expect(gate.due(0)).toBe(true);
    expect(gate.due(16)).toBe(false);
    setGameFps(144);
    expect(gate.due(24)).toBe(true);
    // 144 frames a second is 6.94 ms apart: the next frame of the old 30 fps
    // rhythm is far past it, and a frame 6 ms later is not.
    expect(gate.due(30)).toBe(false);
    expect(gate.due(32)).toBe(true);
    setGameFps(FPS_DEFAULT);
  });
});
