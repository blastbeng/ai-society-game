import { useEffect, useRef } from 'react';
import { Application } from 'pixi.js';
import type { SpawnPoint } from '@ais/world';
import { WorldEngine, type FrameInfo } from '../render/world';

interface Props {
  seed: number;
  spawn: SpawnPoint;
  simMinutes: number;
  speed: number;
  paused: boolean;
  ambient?: boolean;
  onFrame?: (info: FrameInfo) => void;
  onLoading?: (loading: boolean, progress: number) => void;
  onEngine?: (engine: WorldEngine | null) => void;
}

export function MapCanvas({ seed, spawn, simMinutes, speed, paused, ambient, onFrame, onLoading, onEngine }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const frameRef = useRef(onFrame);
  const loadingRef = useRef(onLoading);

  frameRef.current = onFrame;
  loadingRef.current = onLoading;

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
    host.appendChild(app.view as HTMLCanvasElement);
    (app.view as HTMLCanvasElement).setAttribute('aria-label', 'Isometric world map');
    // The engine paints its atlas synchronously; the loading veil covers it.
    try {
      engine = new WorldEngine(app, {
        seed,
        spawn,
        simMinutes,
        onFrame: (info) => frameRef.current?.(info),
        onLoading: (loading, progress) => loadingRef.current?.(loading, progress),
      });
      engineRef.current = engine;
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__ais = engine;
      onEngine?.(engine);
      if (ambient) {
        (app.view as HTMLCanvasElement).style.pointerEvents = 'none';
      }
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
        engine?.destroy();
        if (app.renderer) app.destroy(true, { children: true });
      }
    };
    // The engine is rebuilt only when the world changes, never on a HUD update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  useEffect(() => {
    engineRef.current?.setTime(simMinutes, speed, paused);
  }, [simMinutes, speed, paused]);

  return <div ref={hostRef} className="map-host" />;
}
