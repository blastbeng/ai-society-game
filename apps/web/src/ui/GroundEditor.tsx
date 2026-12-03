import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PLAYER, WORLD, basinOf, brushCells, drainFrom, groundBiasOf, groundPlaneOf, groundShapeOf, heightWith,
  isWaterMode, planetMaterialAt, poolLine, pourInto, shiftVolumeM3, strokeTiles, waterEdges,
  type BasinReading, type BrushShape, type GroundMode, type GroundShift, type MaterialId, type PoolLine,
} from '@ais/world';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import { MOBILE_BREAKPOINT_PX } from '../render/iso';
import type { GroundPreview } from '../render/world';
import type { GroundView, PlayerView, ShiftView } from '../types';
import { refusalText } from './refusal';

/**
 * The ground editor: a mode, not a form.
 *
 * The tool this replaces was a sheet that opened beside a point and asked to be
 * closed before the next act. It could move ground, and it could not answer the
 * two questions a hand actually has — *what will the water do here*, and *can I
 * keep painting* — so it felt like a form with a bug in it, which is what it
 * was. This is a mode: the brush stays in the hand, every stroke is a record,
 * the last one can be taken back without opening anything, and the readout
 * never stops answering.
 *
 * Four decisions, and each of them is a rule:
 *
 * - **Entering the editor is the confirmation.** A two-step button on every
 *   stroke made a mode impossible; the header says, before anything is painted,
 *   that every stroke moves the ground and can be taken back, and the panel
 *   keeps the way back one press away. The acts themselves are unchanged: they
 *   are `WorldAction`s with provenance, an audit line and a take-back.
 * - **The water is read, not estimated.** `basinOf` asks the same `waterAt` the
 *   tiles and the bodies ask, with the record the act is about to write, so the
 *   sentence in the panel and the lake under the brush cannot disagree. It costs
 *   a hydrology block, so it is read after a short pause rather than on every
 *   pointer sample, and it says `…` while it is being read.
 * - **The footprint is the same function the server calls.** `brushCells` and
 *   `strokeTiles` on both sides: what the map washes is the ground the act
 *   takes, and a preset only sets the numbers, never the shape.
 * - **Nothing is named by its content.** The presets are sizes of matter (a
 *   radius and a depth), never a promise about what will stand there: the
 *   world decides whether the hollow fills, and the panel says what it decided.
 */
export interface GroundEditorProps {
  lang: Lang;
  seed: number;
  /** The moved ground the state reports: the field every preview stands on. */
  ground: ShiftView[];
  /** The path the hand has drawn on the map, flat `[x, y, …]` tiles. */
  stroke: number[] | null;
  onChanged: () => void;
  onClose: () => void;
  onPreview: (preview: GroundPreview | null) => void;
  /** The brush is in the hand: a press on the map paints instead of panning. */
  onBrush: (on: boolean) => void;
  onClearStroke: () => void;
}

/** A reading of the water, with the two shapes the map paints from it. */
interface WaterReading {
  reading: BasinReading;
  wet: number[];
  drained: number[];
  /** The pool a water act measured, so the panel and the budget can quote it. */
  pool?: PoolLine;
}

/** How long the hand must be still before the water is read (it costs a block). */
const WATER_DELAY_MS = 420;

export function GroundEditor({
  lang, seed, ground, stroke, onChanged, onClose, onPreview, onBrush, onClearStroke,
}: GroundEditorProps) {
  const t = dict(lang);
  // The tool's numbers and today's remaining budget come from the world, not
  // from a copy written here: `PLAYER` is the default while the answer arrives,
  // and the answer is what the sliders and the budget line use.
  const [limits, setLimits] = useState<PlayerView['limits'] | null>(null);
  const loadLimits = useCallback(() => {
    void api.player().then((p) => setLimits(p.limits)).catch(() => undefined);
  }, []);
  useEffect(() => { loadLimits(); }, [loadLimits]);
  const [mode, setMode] = useState<GroundMode>('dig');
  const [shape, setShape] = useState<BrushShape>('disc');
  const [radius, setRadius] = useState<number>(limits?.brushRadiusTiles ?? PLAYER.BRUSH_RADIUS_TILES);
  const [depth, setDepth] = useState<number>(limits?.shiftDepthM ?? PLAYER.SHIFT_DEPTH_M);
  const [spread, setSpread] = useState<number>(limits?.shiftSpreadTiles ?? PLAYER.SHIFT_SPREAD_TILES);
  const [strength, setStrength] = useState<number>(PLAYER.BRUSH_STRENGTH);
  /** Metres cubed of water a pour sets down or a drain takes away. */
  const [volume, setVolume] = useState<number>(PLAYER.WATER_VOLUME_M3);
  const [preset, setPreset] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [water, setWater] = useState<WaterReading | null>(null);
  /** The strokes of this session that can still be taken back, newest last. */
  const [undo, setUndo] = useState<Array<{ id: string; at: number; volumeM3: number }>>([]);
  const [help, setHelp] = useState<boolean>(
    () => (typeof window === 'undefined' ? false : window.innerWidth >= MOBILE_BREAKPOINT_PX),
  );

  // The tool is in the hand for as long as the editor is open, and the map goes
  // back to being a map when it closes.
  useEffect(() => {
    onBrush(true);
    return () => onBrush(false);
  }, [onBrush]);

  /** A square metre of ground, once: every readout below is in these. */
  const tileArea = WORLD.TILE_METRES * WORLD.TILE_METRES;

  // The footprint is the stroke grown by the brush's width, through the same
  // function the server calls, so what the map draws is what the act will take.
  const cells = useMemo(
    () => (stroke && stroke.length >= 2 ? brushCells(strokeTiles(stroke), radius, shape) : null),
    [stroke, radius, shape],
  );
  const used = cells ?? null;
  const tiles = used ? used.length / 2 : 0;

  /** A levelling, a filling and a rake have no depth: the ground decides. */
  const reads = mode === 'level' || mode === 'fill' || mode === 'smooth';
  /** The two verbs that move water and no ground. */
  const waterMode = isWaterMode(mode);

  // The act as the world would record it, with the plane and the rake's bias read
  // by the **same** functions the server reads them with.
  const probe = useMemo<ShiftView | null>(() => {
    if (!used || !used.length) return null;
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (let i = 0; i < used.length; i += 2) {
      if (used[i] < minX) minX = used[i];
      if (used[i] > maxX) maxX = used[i];
      if (used[i + 1] < minY) minY = used[i + 1];
      if (used[i + 1] > maxY) maxY = used[i + 1];
    }
    const span = Math.max(1, Math.round(Math.hypot(maxX - minX, maxY - minY) / 2));
    const base: ShiftView = {
      id: 'preview', x: used[0], y: used[1], radiusTiles: span,
      dropM: reads ? 0 : depth, spreadTiles: spread, tick: 0, by: 'preview', cells: used, mode,
    };
    if (mode === 'level' || mode === 'fill') {
      const plane = groundPlaneOf(mode, seed, ground, used);
      if (plane != null) base.planeM = plane;
    }
    if (mode === 'smooth') {
      base.strength = strength;
      base.biasM = groundBiasOf(seed, ground, used);
    }
    // A water act moves no ground, so its volume is the water it carries and
    // nothing here: the pool is measured after the hand is still (it reads the
    // hydrology), in the effect below, and the budget follows it.
    base.volumeM3 = waterMode ? 0 : shiftVolumeM3(seed, ground, base);
    return base;
  }, [used, seed, ground, depth, spread, mode, strength, reads, waterMode]);

  /** The shape of the act: where the matter goes, how wide, how deep. */
  const shapeOf = useMemo(() => (probe ? groundShapeOf(seed, probe as GroundShift) : null), [probe, seed]);

  const readout = useMemo(() => {
    if (!probe || !used) return null;
    let sx = 0; let sy = 0;
    for (let i = 0; i < used.length; i += 2) { sx += used[i]; sy += used[i + 1]; }
    const cx = Math.round(sx / (used.length / 2));
    const cy = Math.round(sy / (used.length / 2));
    return {
      centre: { x: cx, y: cy },
      deposit: shapeOf ? { x: Math.round(shapeOf.depositX), y: Math.round(shapeOf.depositY) } : null,
      planeM: probe.planeM ?? null,
      before: heightWith(seed, cx, cy, ground),
      after: heightWith(seed, cx, cy, [...ground, probe as GroundShift]),
      volumeM3: Math.round(probe.volumeM3 ?? shapeOf?.volumeM3 ?? 0),
      areaM2: Math.round((used.length / 2) * tileArea),
      /**
       * The earth under the stroke, read from the same field the server reads it
       * from: it is what the hand digs out and what it will lay, so the hand is
       * told before it acts which substance it is about to move.
       */
      earth: waterMode ? null : planetMaterialAt(seed, cx, cy, ground),
    };
  }, [probe, used, shapeOf, seed, ground, tileArea, waterMode]);

  const budget = limits?.shiftBudgetM3PerDay ?? PLAYER.SHIFT_BUDGET_M3_PER_DAY;
  const spent = limits?.shiftSpentTodayM3 ?? 0;
  const left = Math.max(0, budget - spent);
  /**
   * The matter the act spends, whichever state it is in: ground moved for the
   * five ground verbs, water carried for the two water ones — the budget is of
   * matter, and the journal counts both (`SHIFT_BUDGET_M3_PER_DAY`).
   */
  const movedM3 = waterMode
    ? (water?.pool
      ? (mode === 'pour' ? water.pool.heldM3 + water.pool.spilledM3 : water.pool.removedM3)
      : 0)
    : (readout?.volumeM3 ?? 0);
  const overBudget = readout != null && movedM3 > left;

  // The water, read after the hand has been still: it costs one hydrology block
  // (~105 ms measured on the desktop host), and a readout that stuttered on
  // every pointer sample would make the brush unusable.
  const probeKey = probe
    ? `${probe.x}:${probe.y}:${probe.mode}:${probe.dropM}:${probe.planeM ?? ''}:${probe.cells?.length}`
      + `:${probe.cells?.[0]}:${probe.volumeM3 ?? 0}:${waterMode ? volume : ''}`
    : '';
  const waterTimer = useRef<number | null>(null);
  useEffect(() => {
    if (waterTimer.current != null) window.clearTimeout(waterTimer.current);
    // A reading belongs to the stroke it was read on: a stale number under a new
    // stroke would be the tool lying about water it has not asked about.
    setWater(null);
    if (!probe) return;
    let record = probe as GroundShift;
    waterTimer.current = window.setTimeout(() => {
      // The read runs in its own task so a frame is painted first: the wash of
      // the footprint must be on the screen before the main thread goes quiet
      // for the length of a block.
      //
      // A water act is measured here, once, by the same functions the server
      // measures it with: the level the water stands at comes from the ground
      // and the volume, and the record the preview is read with is the record
      // the act would write. The map, the sentence and the act cannot disagree
      // because they are the same three lines of arithmetic.
      let pool: PoolLine | undefined;
      if (waterMode) {
        const measured = mode === 'pour'
          ? pourInto(seed, ground as GroundShift[], used!, volume)
          : drainFrom(seed, ground as GroundShift[], used!, volume);
        if (measured) {
          pool = poolLine(mode as 'pour' | 'drain', measured);
          record = { ...record, pool, volumeM3: mode === 'pour' ? pool.heldM3 + pool.spilledM3 : pool.removedM3 };
        }
      }
      const edges = waterEdges(seed, ground as GroundShift[], record);
      const reading = basinOf(seed, ground as GroundShift[], record);
      setWater({ reading, wet: edges.wet, drained: edges.drained, pool });
    }, WATER_DELAY_MS);
    return () => {
      if (waterTimer.current != null) window.clearTimeout(waterTimer.current);
    };
    // `ground` is a state poll: a new array every few seconds must not re-read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probeKey, seed]);

  // What the map draws: the footprint, the ground the matter lands on, and the
  // water — never a ring in a place the hand did not point at.
  useEffect(() => {
    if (!probe || !readout) {
      onPreview(null);
      return;
    }
    onPreview({
      x: probe.x, y: probe.y, radiusTiles: probe.radiusTiles, spreadTiles: spread,
      cells: probe.cells ?? [], mode,
      wet: water?.wet ?? [],
      drained: water?.drained ?? [],
      waterM: water?.reading.surfaceM ?? null,
    });
  }, [probe, readout, spread, mode, water, onPreview]);

  const apply = useCallback(async () => {
    if (busy || !probe || !used || !stroke) return;
    setBusy(true);
    setMsg(null);
    try {
      const result: GroundView = await api.ground({
        x: probe.x, y: probe.y, depthM: depth, spreadTiles: spread,
        stroke, brushRadius: radius, shape, mode,
        ...(mode === 'smooth' ? { strength } : {}),
        ...(waterMode ? { volumeM3: volume } : {}),
      });
      setUndo((prev) => [...prev, { id: result.shift.id, at: Date.now(), volumeM3: result.volumeM3 }]);
      const pool = result.shift.pool;
      if (mode === 'pour' && pool) {
        setMsg(t.groundPourDone
          .replace('{held}', `${pool.heldM3.toLocaleString()}`)
          .replace('{surface}', `${Math.round(pool.surfaceM * 10) / 10}`)
          .replace('{area}', `${Math.round(result.water.areaM2).toLocaleString()}`)
          .replace('{spilled}', `${pool.spilledM3.toLocaleString()}`));
      } else if (mode === 'drain' && pool) {
        setMsg(t.groundDrainDone
          .replace('{removed}', `${pool.removedM3.toLocaleString()}`)
          .replace('{from}', `${Math.round((pool.tookFromM ?? pool.surfaceM) * 10) / 10}`)
          .replace('{to}', `${Math.round(pool.surfaceM * 10) / 10}`)
          .replace('{held}', `${pool.heldM3.toLocaleString()}`));
      } else {
        const said = mode === 'raise' ? t.groundRaisedDone
          : mode === 'level' ? t.groundLevelDone
            : mode === 'fill' ? t.groundFillDone
              : mode === 'smooth' ? t.groundSmoothDone
                : t.groundDone;
        setMsg(said
          .replace('{from}', `${result.before.height}`)
          .replace('{to}', `${result.after.height}`)
          .replace('{deposit}', `${result.deposit.height}`));
      }
      onClearStroke();
      // The budget the panel shows is the budget the world has left, so it is
      // asked again rather than decremented here.
      loadLimits();
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.groundRefused));
    } finally {
      setBusy(false);
    }
  }, [busy, probe, used, stroke, depth, spread, radius, shape, mode, strength, lang, t, onClearStroke, onChanged, loadLimits]);

  const takeBack = useCallback(async () => {
    const last = undo[undo.length - 1];
    if (!last || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.unground(last.id);
      setUndo((prev) => prev.slice(0, -1));
      setMsg(t.groundUndone);
      loadLimits();
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.groundRefused));
    } finally {
      setBusy(false);
    }
  }, [undo, busy, lang, t, onChanged, loadLimits]);

  // The keyboard is the tool's: five verbs, a wider or narrower brush, apply,
  // clear, take back, leave. A hand on a keyboard should not need the mouse.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const verbs: GroundMode[] = ['dig', 'raise', 'level', 'fill', 'smooth'];
      const digit = Number(e.key);
      if (digit >= 1 && digit <= 5) {
        e.preventDefault();
        setMode(verbs[digit - 1]);
        setPreset(null);
        return;
      }
      if (e.key === '[') { e.preventDefault(); setRadius((r) => Math.max(PLAYER.BRUSH_RADIUS_MIN_TILES, r - 1)); setPreset(null); return; }
      if (e.key === ']') { e.preventDefault(); setRadius((r) => Math.min(PLAYER.BRUSH_RADIUS_MAX_TILES, r + 1)); setPreset(null); return; }
      if (e.key === 'Enter' && tiles > 0) { e.preventDefault(); void apply(); return; }
      if (e.key === 'Backspace') { e.preventDefault(); onClearStroke(); return; }
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [apply, onClearStroke, onClose, tiles]);

  const hint = mode === 'level' ? t.groundLevelHint
    : mode === 'fill' ? t.groundFillHint
      : mode === 'smooth' ? t.groundSmoothHint
        : t.groundHint;

  const verbs: Array<{ mode: GroundMode; label: string }> = [
    { mode: 'dig', label: t.groundDig },
    { mode: 'raise', label: t.groundRaise },
    { mode: 'level', label: t.groundLevelMode },
    { mode: 'fill', label: t.groundFillMode },
    { mode: 'smooth', label: t.groundSmoothMode },
    { mode: 'pour', label: t.groundPour },
    { mode: 'drain', label: t.groundDrain },
  ];
  const groundPresets = limits?.groundPresets ?? PLAYER.GROUND_PRESETS;
  const waterPresets = limits?.waterPresets ?? PLAYER.WATER_PRESETS;
  const shapes = limits?.brushShapes ?? ['disc', 'square'];

  /** What the water said, in one sentence. */
  const waterLine = (areaM2: number): string => {
    const r = water!.reading;
    const pool = water!.pool;
    // A water act answers in its own ledger — what stands, what ran off, what
    // was taken — because that is the whole of what it decided.
    if (waterMode && pool) {
      return mode === 'pour'
        ? t.groundPourDone
          .replace('{held}', pool.heldM3.toLocaleString())
          .replace('{surface}', `${Math.round(pool.surfaceM * 10) / 10}`)
          .replace('{area}', Math.round(areaM2).toLocaleString())
          .replace('{spilled}', pool.spilledM3.toLocaleString())
        : t.groundDrainDone
          .replace('{removed}', pool.removedM3.toLocaleString())
          .replace('{from}', `${Math.round((pool.tookFromM ?? pool.surfaceM) * 10) / 10}`)
          .replace('{to}', `${Math.round(pool.surfaceM * 10) / 10}`)
          .replace('{held}', pool.heldM3.toLocaleString());
    }
    if (waterMode) return mode === 'drain' ? t.groundNoWater : t.groundWaterReading;
    if (r.kind) {
      const area = Math.round(r.wetShare * areaM2);
      return t.groundWaterHolds
        .replace('{kind}', r.kind === 'sea' ? t.waterKindSea : r.kind === 'river' ? t.waterKindRiver : t.waterKindLake)
        .replace('{depth}', `${r.maxDepthM}`)
        .replace('{area}', area.toLocaleString());
    }
    if (r.drainedShare > 0) {
      return t.groundWaterDrains.replace('{share}', `${Math.round(r.drainedShare * 100)}`);
    }
    return t.groundWaterNone;
  };

  return (
    <div className="ground-editor" role="dialog" aria-label={t.groundEditorTitle} data-ais-editor>
      <div className="ge-head">
        <div className="ge-titles">
          <div className="ge-title">{t.groundEditorTitle}</div>
          <div className="ge-sub">{t.groundEditorArmed}</div>
        </div>
        <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close} data-close>✕</button>
      </div>

      {/* Everything between the title and the actions scrolls; the actions are
          pinned to the foot of the panel. On a phone the sheet is 58 vh and the
          content is taller than that, so a scrollable middle with the primary
          action always in sight is the difference between a mode and a dead end
          (measured at 390 × 844 in session 66's art gate). */}
      <div className="ge-body">
      <details className="act-help" open={help} onToggle={(e) => setHelp(e.currentTarget.open)}>
        <summary>{t.groundHow}</summary>
        <p className="act-hint">{hint}</p>
        <p className="act-hint">{t.groundEditorKeys}</p>
      </details>

      <div className="ge-verbs" role="group" aria-label={t.groundMode}>
        {verbs.map((verb, i) => (
          <button
            key={verb.mode}
            type="button"
            className={`ge-verb ge-${verb.mode} ${mode === verb.mode ? 'active' : ''}`}
            aria-pressed={mode === verb.mode}
            data-verb={verb.mode}
            title={`${verb.label} · ${i + 1}`}
            onClick={() => { setMode(verb.mode); setPreset(null); }}
          >{verb.label}</button>
        ))}
      </div>

      <div className="ge-presets" role="group" aria-label={t.groundPreset}>
        {waterMode
          ? waterPresets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={preset === p.id ? 'ge-chip active' : 'ge-chip'}
              aria-pressed={preset === p.id}
              data-preset={p.id}
              onClick={() => {
                setPreset(p.id);
                setMode(p.verb);
                setVolume(p.volumeM3);
              }}
            >{t[`preset_${p.id}` as keyof typeof t] ?? p.id}</button>
          ))
          : groundPresets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={preset === p.id ? 'ge-chip active' : 'ge-chip'}
              aria-pressed={preset === p.id}
              data-preset={p.id}
              onClick={() => {
                setPreset(p.id);
                setMode(p.mode);
                setRadius(p.radiusTiles);
                setSpread(p.spreadTiles);
                if (p.depthM > 0) setDepth(p.depthM);
              }}
            >{t[`preset_${p.id}` as keyof typeof t] ?? p.id}</button>
          ))}
      </div>

      <div className="ge-tools">
        <div className="ge-shapes" role="group" aria-label={t.groundShape}>
          {shapes.map((s) => (
            <button
              key={s}
              type="button"
              className={shape === s ? 'pair-btn active' : 'pair-btn'}
              aria-pressed={shape === s}
              data-shape={s}
              onClick={() => setShape(s)}
            >{s === 'square' ? t.groundShapeSquare : t.groundShapeDisc}</button>
          ))}
        </div>
        <label className="ge-slider">
          <span>{t.groundBrush}</span>
          <input
            type="range"
            data-slider="brush"
            min={limits?.brushRadiusMinTiles ?? PLAYER.BRUSH_RADIUS_MIN_TILES}
            max={limits?.brushRadiusMaxTiles ?? PLAYER.BRUSH_RADIUS_MAX_TILES}
            step={1}
            value={radius}
            onChange={(e) => { setRadius(Number(e.target.value)); setPreset(null); }}
          />
          <b>{radius}</b>
        </label>
      </div>

      {reads || waterMode ? null : (
        <label className="ge-slider">
          <span>{t.groundDepth}</span>
          <input
            type="range"
            data-slider="depth"
            min={limits?.shiftDepthMinM ?? PLAYER.SHIFT_DEPTH_MIN_M}
            max={limits?.shiftDepthMaxM ?? PLAYER.SHIFT_DEPTH_MAX_M}
            step={0.5}
            value={depth}
            onChange={(e) => { setDepth(Number(e.target.value)); setPreset(null); }}
          />
          <b>{depth} m</b>
        </label>
      )}

      {mode === 'smooth' ? (
        <label className="ge-slider">
          <span>{t.groundStrength}</span>
          <input
            type="range"
            data-slider="strength"
            min={PLAYER.BRUSH_STRENGTH_MIN}
            max={PLAYER.BRUSH_STRENGTH_MAX}
            step={0.05}
            value={strength}
            onChange={(e) => setStrength(Number(e.target.value))}
          />
          <b>{Math.round(strength * 100)}%</b>
        </label>
      ) : null}

      {waterMode ? (
        <label className="ge-slider">
          <span>{t.groundWaterVolume}</span>
          <input
            type="range"
            data-slider="water"
            min={limits?.waterVolumeMinM3 ?? PLAYER.WATER_VOLUME_MIN_M3}
            max={limits?.waterVolumeMaxM3 ?? PLAYER.WATER_VOLUME_MAX_M3}
            step={100}
            value={volume}
            onChange={(e) => { setVolume(Number(e.target.value)); setPreset(null); }}
          />
          <b>{volume.toLocaleString()} m³</b>
        </label>
      ) : null}

      {mode === 'level' || mode === 'smooth' || waterMode ? null : (
        <label className="ge-slider">
          <span>{t.groundSpread}</span>
          <input
            type="range"
            data-slider="spread"
            min={limits?.shiftSpreadMinTiles ?? PLAYER.SHIFT_SPREAD_MIN_TILES}
            max={limits?.shiftSpreadMaxTiles ?? PLAYER.SHIFT_SPREAD_MAX_TILES}
            step={2}
            value={spread}
            onChange={(e) => { setSpread(Number(e.target.value)); setPreset(null); }}
          />
          <b>{spread}</b>
        </label>
      )}

      {readout ? (
        <div className="ge-read">
          <div className="ge-read-row">
            <span>{Math.round(readout.before)} m</span>
            <span className="act-arrow">→</span>
            <b>{Math.round(readout.after)} m</b>
            {readout.planeM != null ? <span>{t.groundPlane} {Math.round(readout.planeM)} m</span> : null}
            <span>{tiles.toLocaleString()} {t.tiles} · {readout.areaM2.toLocaleString()} m²</span>
          </div>
          {/* What the ground under the stroke is made of: the hand is about to
              take it and lay it, and it is the same earth at both ends. */}
          {readout.earth ? (
            <div className="ge-earth">
              {t.groundEarth.replace('{earth}', String(t[`mat_${readout.earth}` as keyof typeof t] ?? readout.earth))}
            </div>
          ) : null}
          {/* The water arrives a beat after the heights, because it costs a
              block: the hand must not be left without a number while it waits,
              and the line says so instead of showing the empty state of a tool
              nobody has drawn with. */}
          <div className={water ? `ge-water ${water.reading.kind ? 'wet' : water.reading.drainedShare > 0 ? 'dry' : ''}` : 'ge-water'}>
            {water ? waterLine(readout.areaM2) : t.groundWaterReading}
          </div>
          <div className={overBudget ? 'ge-budget over' : 'ge-budget'}>
            {overBudget
              ? t.groundOverBudget.replace('{need}', movedM3.toLocaleString()).replace('{left}', left.toLocaleString())
              : t.groundBudgetLeft
                .replace('{used}', movedM3.toLocaleString())
                .replace('{left}', left.toLocaleString())}
          </div>
        </div>
      ) : (
        <div className="ge-read">
          <div className="act-preview empty">{t.groundNoStroke}</div>
        </div>
      )}

      {msg ? <div className="act-msg">{msg}</div> : null}
      </div>

      <div className="ge-actions">
        <button
          className="primary-btn"
          data-apply
          disabled={busy || tiles === 0 || overBudget || (waterMode && water != null && !water.pool)}
          onClick={() => void apply()}
        >{t.groundApply}</button>
        <button className="ghost-btn" disabled={!stroke} onClick={onClearStroke}>{t.groundClear}</button>
        <button className="ghost-btn" disabled={undo.length === 0 || busy} onClick={() => void takeBack()}>
          {undo.length > 1 ? `${t.groundUndo} (${undo.length})` : t.groundUndo}
        </button>
      </div>
    </div>
  );
}
