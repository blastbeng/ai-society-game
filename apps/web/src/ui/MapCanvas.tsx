import { useEffect, useRef } from 'react';
import { Application } from 'pixi.js';
import type { SpawnPoint } from '@ais/world';
import { WorldEngine, type FrameInfo, type PaintStroke, type WorldHit } from '../render/world';

interface Props {
  seed: number;
  spawn: SpawnPoint;
  simMinutes: number;
  speed: number;
  paused: boolean;
  /**
   * Frames per second the map may draw, `Infinity` for no limit. The page owns
   * the choice (see `render/framerate.ts`); the canvas hands it to the engine at
   * mount and keeps the running engine in step with it.
   */
  maxFPS: number;
  ambient?: boolean;
  onFrame?: (info: FrameInfo) => void;
  onLoading?: (loading: boolean, progress: number) => void;
  onEngine?: (engine: WorldEngine | null) => void;
  onSelect?: (id: string | null) => void;
  /** Right button, held finger or the menu key: what the world has there. */
  onContext?: (hit: WorldHit) => void;
  /** A tool in the hand: the tiles the hand crosses while it draws on the ground. */
  onPaint?: (stroke: PaintStroke) => void;
}

export function MapCanvas({
  seed, spawn, simMinutes, speed, paused, maxFPS, ambient, onFrame, onLoading, onEngine, onSelect, onContext, onPaint,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const frameRef = useRef(onFrame);
  const loadingRef = useRef(onLoading);
  const selectRef = useRef(onSelect);
  const contextRef = useRef(onContext);
  const paintRef = useRef(onPaint);

  frameRef.current = onFrame;
  loadingRef.current = onLoading;
  selectRef.current = onSelect;
  contextRef.current = onContext;
  paintRef.current = onPaint;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let engine: WorldEngine | null = null;
    // The map is drawn by 2D sprite batching over WebGL2 and *must* stay on the
    // GPU: `forceCanvas` off (never the Canvas2D fallback when a context exists),
    // `high-performance` so a dual-GPU machine picks the dedicated card, MSAA off
    // because multi-sampling a full-screen tile world costs fill rate the RPi5
    // does not have and blurs pixel art. The engine reports the backend it got.
    const app = new Application({
      resizeTo: host,
      background: 0x070d19,
      antialias: false,
      powerPreference: 'high-performance',
      forceCanvas: false,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      autoDensity: true,
      clearBeforeRender: true,
    });
    const canvas = app.view as HTMLCanvasElement;
    canvasRef.current = canvas;
    host.appendChild(canvas);
    canvas.setAttribute('aria-label', 'Isometric world map');
    // Initial state of this canvas; the effect below keeps it in step with the
    // session, which resolves a moment later.
    canvas.style.pointerEvents = ambient ? 'none' : 'auto';
    // The engine paints its atlas synchronously; the loading veil covers it.
    try {
      engine = new WorldEngine(app, {
        seed,
        spawn,
        simMinutes,
        maxFPS,
        onFrame: (info) => frameRef.current?.(info),
        onLoading: (loading, progress) => loadingRef.current?.(loading, progress),
        onSelect: (id) => selectRef.current?.(id),
        onContext: (hit) => contextRef.current?.(hit),
        onPaint: (stroke) => paintRef.current?.(stroke),
      });
      engineRef.current = engine;
      // The map's engine is handed to the page for one reason: the verification
      // harness (`scripts/paint-check.mjs`) drives a real pointer and a real
      // camera from outside the app, and it must drive the *bundle that ships*,
      // not only the dev transform. A dev server always exposes it; a built
      // bundle does so only when the page is opened with `?harness=1`.
      if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('harness')) {
        (window as unknown as Record<string, unknown>).__ais = engine;
      }
      onEngine?.(engine);
    } catch (err) {
      console.error('[world] failed to start', err);
      loadingRef.current?.(false, 1);
    }

    const ro = new ResizeObserver(() => {
      if (!engine) return;
      app.renderer.resize(host.clientWidth, host.clientHeight);
      engine.resize();
    });
    ro.observe(host);

    return () => {
      disposed = true;
      if (disposed) {
        ro.disconnect();
        onEngine?.(null);
        engineRef.current = null;
        canvasRef.current = null;
        engine?.destroy();
        if (app.renderer) app.destroy(true, { children: true });
      }
    };
    // The engine is rebuilt only when the world changes, never on a HUD update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  // The ambience (login screen, before the session arrives) is a picture, not a
  // control surface, so its canvas must not swallow the pointer. That decision
  // belongs to the *current* props, not to the mount: the world hint resolves
  // before `/api/me`, so the canvas is created while the visitor is still
  // anonymous and then has to become interactive when the session arrives.
  // Setting it once in the mount effect left every logged-in player with a
  // canvas that ignored the wheel and the drag.
  useEffect(() => {
    const el = canvasRef.current;
    if (el) el.style.pointerEvents = ambient ? 'none' : 'auto';
  }, [ambient]);

  useEffect(() => {
    engineRef.current?.setTime(simMinutes, speed, paused);
  }, [simMinutes, speed, paused]);

  // The cap is a setting, not a build: the engine that is already running takes
  // it on the next frame. `maxFPS` is read from a ref because the mount effect
  // above is keyed to the world, not to this — the value it captured at mount is
  // the one the engine starts with, and this is what keeps it honest afterwards.
  useEffect(() => {
    engineRef.current?.setMaxFPS(maxFPS);
  }, [maxFPS]);

  return <div ref={hostRef} className="map-host" />;
}
