import { useEffect, useMemo, useState } from 'react';
import {
  BIOME_LIST, PLAYER, WORLD, burntAreaTiles, fuelAt, groundShapeOf, heightWith, levelOfHeight,
  weatherAt, weatherCategory, windCompass, worldTime,
  type ClimateField,
} from '@ais/world';
import type {
  BodyView, ChronicleEvent, CollectiveView, ConceptView, FireView, ForcingView, FrameInfo,
  PublicWorld, SessionUser, ShiftView} from '../types';
import { api } from '../api';
import { BodySheet, actionLabel, causeLabel } from './BodySheet';
import { TechniqueCard } from './Technique';
import { biomeLabel, dict, type Lang } from '../i18n';
import { HUMAN_HEIGHT_PX, ZOOM_LEVELS } from '../render/iso';
import { WeatherIcon, weatherKey } from './WeatherIcon';
import { ChevronIcon, CloseIcon, TalkIcon } from './Icons';
import { SpeedMenu } from './SpeedMenu';
import { ErrorBoundary } from './ErrorBoundary';

export type DrawerKind = 'world' | 'chronicle' | 'codex' | 'inhabitants' | 'admin' | null;

interface Common {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  onClose: () => void;
}

export function Drawer({
  kind, onClose, lang, frame, world, user, chronicle, bodies, codex, collectives, selectedId, followingId,
  onSpeed, onReset, onExport, onSelect, onFollow, onRename, worldAdmin, onTalk, talkingId, onOpenLlm,
  forcings, onAirChanged, onAirPreview, ground, onGroundChanged, onGroundPreview,
  fires, onFireChanged, onFirePreview,
}: Common & {
  /** The fronts this world has burning, as the state reports them. */
  fires: FireView[];
  /** An act changed the world: reload the state now instead of at the next poll. */
  onFireChanged: () => void;
  /** Where the hand would set the ground alight, drawn before it acts. */
  onFirePreview: (preview: { x: number; y: number } | null) => void;
  /** The ground this world has moved, as the state reports it. */
  ground: ShiftView[];
  /** An act changed the ground: reload the state now instead of at the next poll. */
  onGroundChanged: () => void;
  /** Where the hand would move the ground, drawn before it acts. */
  onGroundPreview: (preview: { x: number; y: number; radiusTiles: number; spreadTiles: number } | null) => void;
  /** The perturbations of the air in force, as the world's state reports them. */
  forcings: ForcingView[];
  /** An act changed the world: reload the state now instead of at the next poll. */
  onAirChanged: () => void;
  /** Where the hand is about to act, drawn on the ground before it acts. */
  onAirPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
  kind: Exclude<DrawerKind, null>;
  chronicle: ChronicleEvent[];
  bodies: BodyView[];
  codex: ConceptView[];
  collectives: CollectiveView[];
  selectedId: string | null;
  followingId: string | null;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: (seed?: number) => void;
  onExport: () => void;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
  onRename: (name: string) => void;
  worldAdmin: boolean;
  /** Words and matter open in their own window, on this body. */
  onTalk: (bodyId: string) => void;
  /** The body the chat window is already open on, if any. */
  talkingId: string | null;
  /** The gateway is deployment configuration: it opens in its own window. */
  onOpenLlm: () => void;
}) {
  const t = dict(lang);
  const titles: Record<Exclude<DrawerKind, null>, string> = {
    world: t.world,
    chronicle: t.chronicle,
    codex: t.codex,
    inhabitants: t.inhabitants,
    admin: t.admin,
  };
  return (
    <aside className={`drawer drawer-${kind}`} aria-label={titles[kind]}>
      <div className="drawer-head">
        <div>
          <div className="eyebrow">{titles[kind]}</div>
          <div className="drawer-title">{kind === 'world' ? (world?.name ?? t.world) : titles[kind]}</div>
        </div>
        <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close}>
          <CloseIcon />
        </button>
      </div>
      <div className="drawer-body">
        {/* One section at a time, and a section that throws is contained: the
            map behind it keeps running instead of the whole screen going black. */}
        <ErrorBoundary
          key={kind}
          title={t.panelFailed}
          hint={t.panelFailedHint}
          retry={t.panelRetry}
        >
        {kind === 'world' && (
          <WorldDrawer
            lang={lang}
            frame={frame}
            world={world}
            user={user}
            forcings={forcings}
            onAirChanged={onAirChanged}
            onAirPreview={onAirPreview}
            ground={ground}
            onGroundChanged={onGroundChanged}
            onGroundPreview={onGroundPreview}
            fires={fires}
            onFireChanged={onFireChanged}
            onFirePreview={onFirePreview}
          />
        )}
        {kind === 'chronicle' && <ChronicleDrawer lang={lang} events={chronicle} />}
        {kind === 'codex' && <CodexDrawer lang={lang} codex={codex} collectives={collectives} />}
        {kind === 'inhabitants' && (
          <InhabitantsDrawer
            lang={lang}
            bodies={bodies}
            selectedId={selectedId}
            followingId={followingId}
            onSelect={onSelect}
            onFollow={onFollow}
            onTalk={onTalk}
            talkingId={talkingId}
          />
        )}
        {kind === 'admin' && (
          <AdminDrawer lang={lang} frame={frame} world={world} user={user} worldAdmin={worldAdmin} onSpeed={onSpeed} onReset={onReset} onExport={onExport} onRename={onRename} onOpenLlm={onOpenLlm} />
        )}
        </ErrorBoundary>
      </div>
    </aside>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

function WorldDrawer({
  lang, frame, world, user, forcings, onAirChanged, onAirPreview, ground, onGroundChanged, onGroundPreview,
  fires, onFireChanged, onFirePreview,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  forcings: ForcingView[];
  onAirChanged: () => void;
  onAirPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
  ground: ShiftView[];
  onGroundChanged: () => void;
  onGroundPreview: (preview: { x: number; y: number; radiusTiles: number; spreadTiles: number } | null) => void;
  fires: FireView[];
  onFireChanged: () => void;
  onFirePreview: (preview: { x: number; y: number } | null) => void;
}) {
  const t = dict(lang);
  const w = frame?.weather;
  const category = w ? weatherCategory(w) : 'clear';
  return (
    <>
      <div className="climate-card">
        <div className="climate-top">
          <div className="climate-icon"><WeatherIcon kind={category} size={40} /></div>
          <div>
            <div className="climate-temp">{w ? `${Math.round(w.temperature)}°` : '—'}</div>
            <div className="climate-kind">{w ? t[weatherKey(category)] : '—'}</div>
          </div>
          <div className="climate-time">
            {frame?.clock ? `${String(frame.clock.hour).padStart(2, '0')}:${String(frame.clock.minute).padStart(2, '0')}` : '—'}
            <span>{frame?.clock ? t[frame.clock.season] : ''}</span>
          </div>
        </div>
        <div className="stat-grid">
          <Stat label={t.humidity} value={w ? `${Math.round(w.humidity * 100)}%` : '—'} />
          <Stat label={t.pressure} value={w ? `${Math.round(w.pressure)} hPa` : '—'} />
          <Stat label={t.wind} value={w ? `${windCompass(w.windDir)} ${w.windSpeed.toFixed(0)} m/s` : '—'} />
          <Stat label={t.clouds} value={w ? `${Math.round(w.cloud * 100)}%` : '—'} />
          <Stat label={t.precipitation} value={w ? `${w.precipitation.toFixed(1)} mm/h` : '—'} />
          <Stat label={t.visibility} value={w ? `${Math.round(w.visibility * 100)}%` : '—'} />
        </div>
      </div>

      <AirPanel
        lang={lang}
        frame={frame}
        world={world}
        user={user}
        forcings={forcings}
        onAirChanged={onAirChanged}
        onAirPreview={onAirPreview}
      />

      <GroundPanel
        lang={lang}
        frame={frame}
        world={world}
        user={user}
        ground={ground}
        onGroundChanged={onGroundChanged}
        onGroundPreview={onGroundPreview}
      />

      <FirePanel
        lang={lang}
        frame={frame}
        world={world}
        user={user}
        fires={fires}
        onFireChanged={onFireChanged}
        onFirePreview={onFirePreview}
      />

      <div className="panel-block">
        <div className="section-title">{t.terrain}</div>
        <div className="stat-grid two">
          <Stat label={t.biome} value={frame ? biomeLabel(frame.camera.biome, lang) : '—'} />
          <Stat label={t.elevation} value={frame ? `${Math.round(frame.camera.height)} m` : '—'} />
          <Stat label={t.coordinates} value={frame ? `${frame.camera.x}, ${frame.camera.y}` : '—'} />
          <Stat
            label={t.water}
            value={
              world?.spawn?.waterKind
                ? `${t[`waterKind${world.spawn.waterKind.charAt(0).toUpperCase()}${world.spawn.waterKind.slice(1)}`] ?? world.spawn.waterKind} · ${Math.round(world.spawn.waterDistance)} m`
                : t.noWater
            }
          />
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.legend}</div>
        <div className="legend-grid">
          {BIOME_LIST.map((b) => (
            <div className="legend-item" key={b.id}>
              <span className="swatch" style={{ background: b.minimap }} />
              <span>{biomeLabel(b.id, lang)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="note-block">
        <div className="note-mark">t = 0</div>
        <p>{t.nakedPlanet}</p>
      </div>
    </>
  );
}

/**
 * The air of a place, and the hand that may push it.
 *
 * It is a physical perturbation of the same weather model the world simulates:
 * the panel shows what the air *is* and what it *would be*, computed with the
 * same `weatherAt` the server and the map read — so the preview cannot lie about
 * the act. The circle it draws on the ground is the footprint the perturbation
 * will really reach, and the act is confirmed before it is made.
 */
const FIELD_UI: Record<ClimateField, { label: string; unit: string; max: number; step: number; scale: number; start: number }> = {
  temperature: { label: 'forceTemperature', unit: 'K', max: PLAYER.FORCE_TEMP_MAX_K, step: 1, scale: 1, start: 6 },
  humidity: { label: 'forceHumidity', unit: '%', max: PLAYER.FORCE_HUMIDITY_MAX, step: 0.05, scale: 100, start: 0.2 },
  precipitation: { label: 'forcePrecipitation', unit: 'mm/h', max: PLAYER.FORCE_PRECIP_MAX_MM_H, step: 1, scale: 1, start: 8 },
  wind: { label: 'forceWind', unit: 'm/s', max: PLAYER.FORCE_WIND_MAX_MPS, step: 1, scale: 1, start: 6 },
};

function AirPanel({
  lang, frame, world, user, forcings, onAirChanged, onAirPreview,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  forcings: ForcingView[];
  onAirChanged: () => void;
  onAirPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
}) {
  const t = dict(lang);
  const [field, setField] = useState<ClimateField>('temperature');
  const [delta, setDelta] = useState<number>(FIELD_UI.temperature.start);
  const [radius, setRadius] = useState<number>(PLAYER.FORCE_RADIUS_TILES);
  const [global, setGlobal] = useState(false);
  const [minutes, setMinutes] = useState<number>(PLAYER.FORCE_MINUTES);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const cx = frame?.camera.x ?? null;
  const cy = frame?.camera.y ?? null;
  const seed = world?.seed ?? 0;
  // The sky in this panel has to be the sky over the map: the minute the engine
  // drew this frame, in the units of `weatherAt`. Neither `world.tick` (the
  // minute the row was last written, which lags the living world) nor
  // `clock.totalMinutes` (the calendar's own epoch folded in) is that number,
  // and a panel that says "clear" while it rains over the planet is a bug.
  // Whole minutes, so the line does not repaint with every frame.
  const minute = frame ? Math.floor(frame.simMinutes) : null;

  // The ground the hand would act on, drawn where it is: the camera is looking at
  // it, so the ring on the map and the numbers in this panel are the same place.
  useEffect(() => {
    if (cx == null || cy == null) {
      onAirPreview(null);
      return;
    }
    onAirPreview({ x: cx, y: cy, radiusTiles: global ? null : radius });
    return () => onAirPreview(null);
  }, [cx, cy, radius, global, onAirPreview]);

  const ui = FIELD_UI[field];
  // The air as it is: the planet's own weather plus whatever hands are already
  // pushing it, because that is what a body under it is breathing.
  const before = useMemo(
    () => (cx == null || cy == null || minute == null ? null : weatherAt(seed, minute, cx, cy, undefined, forcings)),
    [seed, minute, cx, cy, forcings],
  );
  // And the air as it would be with this hand too, at full strength, so the
  // preview shows what the act reaches and not the ramp on the way there.
  const after = useMemo(() => {
    if (cx == null || cy == null || minute == null) return null;
    const probe = {
      id: 'preview', field, delta, x: cx, y: cy,
      radiusTiles: global ? null : radius,
      from: minute - 1e6, until: minute + 1e6, by: 'preview',
    };
    return weatherAt(seed, minute, cx, cy, undefined, [...forcings, probe]);
  }, [seed, minute, cx, cy, field, delta, radius, global, forcings]);

  const apply = async (): Promise<void> => {
    if (cx == null || cy == null || busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.force({
        field, delta, x: cx, y: cy,
        radiusTiles: global ? null : radius,
        minutes,
      });
      const b = Math.round(result.before.temperature);
      const a = Math.round(result.after.temperature);
      setMsg(t.airDone
        .replace('{from}', `${b}° ${t[`weather${result.before.category.charAt(0).toUpperCase()}${result.before.category.slice(1)}`] ?? result.before.category}`)
        .replace('{to}', `${a}° ${t[`weather${result.after.category.charAt(0).toUpperCase()}${result.after.category.slice(1)}`] ?? result.after.category}`));
      setConfirm(false);
      onAirChanged();
    } catch (err) {
      setMsg(`${t.airRefused} (${(err as Error).message})`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    setMsg(null);
    try {
      await api.unforce(id);
      onAirChanged();
    } catch (err) {
      setMsg(`${t.airRefused} (${(err as Error).message})`);
    }
  };

  const fieldName = (f: ClimateField): string => t[FIELD_UI[f].label];
  const unitOf = (f: ClimateField): string => {
    const cfg = FIELD_UI[f];
    return cfg.scale === 100 ? '%' : cfg.unit;
  };
  const shown = (f: ClimateField, value: number): string => {
    const cfg = FIELD_UI[f];
    const v = value * cfg.scale;
    const rounded = cfg.scale === 100 ? Math.round(v) : Math.round(v * 10) / 10;
    return `${rounded > 0 ? '+' : ''}${rounded} ${unitOf(f)}`;
  };

  return (
    <div className="panel-block air-block">
      <div className="section-title">{t.air}</div>
      <p className="air-hint">{t.airHint}</p>
      <div className="air-place">
        {cx == null || cy == null ? t.airNoPlace : `${t.airPlace}: ${cx}, ${cy}`}
      </div>

      <label className="air-row">
        <span>{t.airWhat}</span>
        <select
          value={field}
          onChange={(e) => {
            const f = e.target.value as ClimateField;
            setField(f);
            setDelta(FIELD_UI[f].start);
            setConfirm(false);
          }}
        >
          {(Object.keys(FIELD_UI) as ClimateField[]).map((f) => (
            <option key={f} value={f}>{fieldName(f)}</option>
          ))}
        </select>
      </label>

      <label className="air-row">
        <span>{t.airHowMuch}</span>
        <input
          type="range"
          min={-ui.max}
          max={ui.max}
          step={ui.step}
          value={delta}
          onChange={(e) => { setDelta(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{shown(field, delta)}</b>
      </label>

      <label className="air-row">
        <span>{t.airRadius}</span>
        <input
          type="range"
          min={PLAYER.FORCE_RADIUS_MIN_TILES}
          max={PLAYER.FORCE_RADIUS_MAX_TILES}
          step={2}
          value={radius}
          disabled={global}
          onChange={(e) => { setRadius(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{global ? t.airWholePlanet : `${radius} ${t.tiles}`}</b>
      </label>

      <label className="air-check">
        <input type="checkbox" checked={global} onChange={(e) => { setGlobal(e.target.checked); setConfirm(false); }} />
        <span>{t.airWholePlanet}</span>
      </label>

      <label className="air-row">
        <span>{t.airDuration}</span>
        <select value={minutes} onChange={(e) => { setMinutes(Number(e.target.value)); setConfirm(false); }}>
          {[30, 60, 180, 360, PLAYER.FORCE_MINUTES_MAX].map((m) => (
            <option key={m} value={m}>{m >= 60 ? `${m / 60} h` : `${m} min`}</option>
          ))}
        </select>
      </label>

      {before && after ? (
        <div className="air-preview">
          <span>{t.airNow}</span>
          <b>{Math.round(before.temperature)}° {t[weatherKey(weatherCategory(before))]}</b>
          <span className="air-arrow">→</span>
          <b>{Math.round(after.temperature)}° {t[weatherKey(weatherCategory(after))]}</b>
        </div>
      ) : null}

      <button
        className={confirm ? 'danger-btn air-apply' : 'primary-btn wide air-apply'}
        onClick={() => void apply()}
        disabled={busy || cx == null}
      >
        {confirm ? t.airConfirm : t.airApply}
      </button>
      {msg ? <div className="air-msg">{msg}</div> : null}

      <div className="section-title">{t.airInForce}</div>
      {forcings.length === 0 ? (
        <p className="form-help small">{t.airEmpty}</p>
      ) : (
        <ul className="air-list">
          {forcings.map((f) => (
            <li key={f.id}>
              <div className="air-list-main">
                <b>{fieldName(f.field)} {shown(f.field, f.delta)}</b>
                <span>
                  {f.radiusTiles == null ? t.airWholePlanet : `${f.radiusTiles} ${t.tiles}`} · {f.x}, {f.y}
                </span>
                <span>{t.airUntil} {String(worldTime(f.until).hour).padStart(2, '0')}:{String(worldTime(f.until).minute).padStart(2, '0')}</span>
              </div>
              {user && (f.by === user.id || user.role === 'admin') ? (
                <button className="wide-btn ghost" onClick={() => void remove(f.id)}>{t.airRemove}</button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The ground of a place, and the hand that may move it.
 *
 * One act takes matter out of a bowl of ground and lays the same matter down
 * downhill: the panel shows the depth it will reach, the volume that will move
 * and the height the ground will have before and after, computed with the same
 * `groundShapeOf` and `heightWith` the server reads — so the numbers cannot
 * disagree with the act. The two rings on the map are the footprint of the bowl
 * and the ground the matter is laid on, because a placement preview that is not
 * drawn where the world will change is a form field, not a world.
 */
function GroundPanel({
  lang, frame, world, user, ground, onGroundChanged, onGroundPreview,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  ground: ShiftView[];
  onGroundChanged: () => void;
  onGroundPreview: (preview: { x: number; y: number; radiusTiles: number; spreadTiles: number } | null) => void;
}) {
  const t = dict(lang);
  const [radius, setRadius] = useState<number>(PLAYER.SHIFT_RADIUS_TILES);
  const [depth, setDepth] = useState<number>(PLAYER.SHIFT_DEPTH_M);
  const [spread, setSpread] = useState<number>(PLAYER.SHIFT_SPREAD_TILES);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const cx = frame?.camera.x ?? null;
  const cy = frame?.camera.y ?? null;
  const seed = world?.seed ?? 0;

  useEffect(() => {
    if (cx == null || cy == null) {
      onGroundPreview(null);
      return;
    }
    onGroundPreview({ x: cx, y: cy, radiusTiles: radius, spreadTiles: spread });
    return () => onGroundPreview(null);
  }, [cx, cy, radius, spread, onGroundPreview]);

  // The ground as it is, and as it would be: the same two functions the server
  // uses, on the same moved ground the state reports.
  const preview = useMemo(() => {
    if (cx == null || cy == null) return null;
    const before = heightWith(seed, Math.round(cx), Math.round(cy), ground);
    const probe: ShiftView = {
      id: 'preview', x: Math.round(cx), y: Math.round(cy),
      radiusTiles: radius, dropM: depth, spreadTiles: spread, tick: 0, by: 'preview',
    };
    const shape = groundShapeOf(seed, probe);
    const after = heightWith(seed, Math.round(cx), Math.round(cy), [...ground, probe]);
    return { before, after, volumeM3: Math.round(shape.volumeM3), shape };
  }, [seed, cx, cy, radius, depth, spread, ground]);

  const apply = async (): Promise<void> => {
    if (cx == null || cy == null || busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.ground({ x: Math.round(cx), y: Math.round(cy), radiusTiles: radius, depthM: depth, spreadTiles: spread });
      setMsg(t.groundDone
        .replace('{from}', `${result.before.height}`)
        .replace('{to}', `${result.after.height}`)
        .replace('{deposit}', `${result.deposit.height}`));
      setConfirm(false);
      onGroundChanged();
    } catch (err) {
      setMsg(`${t.groundRefused} (${(err as Error).message})`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    setMsg(null);
    try {
      await api.unground(id);
      onGroundChanged();
    } catch (err) {
      setMsg(`${t.groundRefused} (${(err as Error).message})`);
    }
  };

  return (
    <div className="panel-block air-block">
      <div className="section-title">{t.ground}</div>
      <p className="air-hint">{t.groundHint}</p>
      <div className="air-place">
        {cx == null || cy == null ? t.groundNoPlace : `${t.groundPlace}: ${Math.round(cx)}, ${Math.round(cy)}`}
      </div>

      <label className="air-row">
        <span>{t.groundRadius}</span>
        <input
          type="range"
          min={PLAYER.SHIFT_RADIUS_MIN_TILES}
          max={PLAYER.SHIFT_RADIUS_MAX_TILES}
          step={1}
          value={radius}
          onChange={(e) => { setRadius(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{radius} {t.tiles}</b>
      </label>

      <label className="air-row">
        <span>{t.groundDepth}</span>
        <input
          type="range"
          min={PLAYER.SHIFT_DEPTH_MIN_M}
          max={PLAYER.SHIFT_DEPTH_MAX_M}
          step={0.5}
          value={depth}
          onChange={(e) => { setDepth(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{depth} m</b>
      </label>

      <label className="air-row">
        <span>{t.groundSpread}</span>
        <input
          type="range"
          min={PLAYER.SHIFT_SPREAD_MIN_TILES}
          max={PLAYER.SHIFT_SPREAD_MAX_TILES}
          step={2}
          value={spread}
          onChange={(e) => { setSpread(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{spread} {t.tiles}</b>
      </label>

      {preview ? (
        <div className="air-preview">
          <span>{Math.round(preview.before)} m</span>
          <span className="air-arrow">→</span>
          <b>{Math.round(preview.after)} m</b>
          <span>{t.groundLevel} {levelOfHeight(preview.after)}</span>
          <span>{t.groundVolume}: ≈ {preview.volumeM3.toLocaleString()} m³</span>
        </div>
      ) : null}

      <button
        className={confirm ? 'danger-btn air-apply' : 'primary-btn wide air-apply'}
        onClick={() => void apply()}
        disabled={busy || cx == null}
      >
        {confirm ? t.groundConfirm : t.groundApply}
      </button>
      {msg ? <div className="air-msg">{msg}</div> : null}

      <div className="section-title">{t.groundMoved}</div>
      {ground.length === 0 ? (
        <p className="form-help small">{t.groundEmpty}</p>
      ) : (
        <ul className="air-list">
          {ground.map((g) => {
            const here = heightWith(seed, g.x, g.y, ground);
            return (
              <li key={g.id}>
                <div className="air-list-main">
                  <b>{g.x}, {g.y}</b>
                  <span>{g.radiusTiles} {t.tiles} · −{g.dropM} m</span>
                  <span>
                    {Math.round(here)} m · {t.groundLevel} {levelOfHeight(here)}
                  </span>
                </div>
                {user && (g.by === user.id || user.role === 'admin') ? (
                  <button className="wide-btn ghost" onClick={() => void remove(g.id)}>{t.groundRemove}</button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * The ground of a place, set alight.
 *
 * The panel does not choose the size of the fire: it gives a place, and shows
 * what the place will do with it — what grows there, which way the wind will
 * carry the flames and how dry the air is — computed with the same `fuelAt` and
 * `weatherAt` the server reads, and the ground a front has taken is reported by
 * the same `burntAreaTiles`. The front's extent is the world's answer, minute
 * after minute, not a slider.
 */
function FirePanel({
  lang, frame, world, user, fires, onFireChanged, onFirePreview,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  fires: FireView[];
  onFireChanged: () => void;
  onFirePreview: (preview: { x: number; y: number } | null) => void;
}) {
  const t = dict(lang);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const cx = frame?.camera.x ?? null;
  const cy = frame?.camera.y ?? null;
  const seed = world?.seed ?? 0;
  const minute = frame?.simMinutes ?? 0;

  useEffect(() => {
    if (cx == null || cy == null) {
      onFirePreview(null);
      return;
    }
    onFirePreview({ x: Math.round(cx), y: Math.round(cy) });
    return () => onFirePreview(null);
  }, [cx, cy, onFirePreview]);

  // What the place would do with a spark: the ground's fuel, the wind and the
  // humidity, from the functions the server reads at the act.
  const preview = useMemo(() => {
    if (cx == null || cy == null) return null;
    const x = Math.round(cx);
    const y = Math.round(cy);
    const fuel = fuelAt(seed, x, y);
    const air = weatherAt(seed, minute, x, y);
    return { fuel, air };
  }, [seed, cx, cy, minute]);

  const apply = async (): Promise<void> => {
    if (cx == null || cy == null || busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.fire({ x: Math.round(cx), y: Math.round(cy) });
      setMsg(t.fireDone
        .replace('{fuel}', `${Math.round(result.fuel * 100)}%`)
        .replace('{wind}', `${result.windSpeed}`)
        .replace('{humidity}', `${Math.round(result.humidity * 100)}%`));
      setConfirm(false);
      onFireChanged();
    } catch (err) {
      setMsg(`${t.fireRefused} (${(err as Error).message})`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string): Promise<void> => {
    setMsg(null);
    try {
      await api.unfire(id);
      onFireChanged();
    } catch (err) {
      setMsg(`${t.fireRefused} (${(err as Error).message})`);
    }
  };

  return (
    <div className="panel-block air-block">
      <div className="section-title">{t.fire}</div>
      <p className="air-hint">{t.fireHint}</p>
      <div className="air-place">
        {cx == null || cy == null ? t.fireNoPlace : `${t.firePlace}: ${Math.round(cx)}, ${Math.round(cy)}`}
      </div>

      {preview ? (
        <div className="air-preview">
          <span>{t.fireFuel} {Math.round(preview.fuel * 100)}%</span>
          <span>{t.fireWind} {preview.air.windSpeed.toFixed(0)} m/s</span>
          <span>{t.humidity} {Math.round(preview.air.humidity * 100)}%</span>
          <b>{preview.fuel < 0.1 ? t.fireNoFuel : t.fireCanCatch}</b>
        </div>
      ) : null}

      <button
        className={confirm ? 'danger-btn air-apply' : 'primary-btn wide air-apply'}
        onClick={() => void apply()}
        disabled={busy || cx == null}
      >
        {confirm ? t.fireConfirm : t.fireApply}
      </button>
      {msg ? <div className="air-msg">{msg}</div> : null}

      <div className="section-title">{t.fireBurning}</div>
      {fires.length === 0 ? (
        <p className="form-help small">{t.fireEmpty}</p>
      ) : (
        <ul className="air-list">
          {fires.map((f) => {
            // One formula for the ground a front has taken: the same one the
            // server reports, so the panel and the chronicle cannot disagree.
            const area = Math.round(burntAreaTiles(f));
            return (
              <li key={f.id}>
                <div className="air-list-main">
                  <b>{Math.round(f.x)}, {Math.round(f.y)}</b>
                  <span>{f.until == null ? t.fireRunning : t.fireOut} · {area} {t.tiles}</span>
                  <span>{t.fireRadius} {f.radiusTiles.toFixed(1)} {t.tiles} · {f.windSpeed.toFixed(0)} m/s</span>
                </div>
                {user && (f.by === user.id || user.role === 'admin') ? (
                  <button className="wide-btn ghost" onClick={() => void remove(f.id)}>{t.fireRemove}</button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const eventKey: Record<string, string> = {
  rain: 'eventRain',
  snow: 'eventSnow',
  storm: 'eventStorm',
  fog: 'eventFog',
  frost: 'eventFrost',
  heat: 'eventHeat',
  wind: 'eventWind',
  clear: 'eventClear',
  flood: 'eventFlood',
  climate: 'eventClimate',
  ground: 'eventGround',
  fire: 'eventFire',
  death: 'eventDeath',
  injury: 'eventInjury',
  birth: 'eventBirth',
  technique: 'eventTechnique',
  word: 'eventWord',
};

function ChronicleDrawer({ lang, events }: { lang: Lang; events: ChronicleEvent[] }) {
  const t = dict(lang);
  const [filter, setFilter] = useState('all');
  const shown = events.filter((e) => filter === 'all' || e.kind === filter);
  return (
    <>
      {events.length > 0 && (
        <div className="filter-row">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t.filter}>
            <option value="all">{t.filter}: all</option>
            {[...new Set(events.map((e) => e.kind))].map((k) => (
              <option key={k} value={k}>{t[eventKey[k] ?? k] ?? k}</option>
            ))}
          </select>
          <span className="count-pill">{shown.length}</span>
        </div>
      )}
      {shown.length === 0 ? (
        <div className="empty-state">
          <div className="empty-glyph">✳</div>
          <p>{t.eventsEmpty}</p>
        </div>
      ) : (
        <div className="timeline">
          {shown.map((e) => {
            const time = worldTime(e.tick);
            return (
              <article className="event" key={e.id}>
                <div className="event-dot" data-kind={e.kind} />
                <div className="event-main">
                  <div className="event-title">{t[eventKey[e.kind] ?? e.kind] ?? e.kind}</div>
                  <div className="event-meta">
                    {t.year} {time.year} · {t.today} {time.dayOfYear} · {String(time.hour).padStart(2, '0')}:{String(time.minute).padStart(2, '0')}
                    <span className="severity">{Math.round(e.severity * 100)}%</span>
                  </div>
                  <details>
                    <summary>{t.details}</summary>
                    <pre>{JSON.stringify(e.data, null, 2)}</pre>
                  </details>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

/**
 * The Codex: the world's model of itself.
 *
 * It renders whatever is in the world, from the records themselves — no section
 * is filled by hand and none is filled with content. At t=0 it is empty; later
 * it holds what somebody has worked out, with the trials that decided it and
 * the body that proposed it. The sections that have no mechanism yet say so
 * instead of pretending to be a list.
 */
function CodexDrawer({ lang, codex, collectives }: { lang: Lang; codex: ConceptView[]; collectives: CollectiveView[] }) {
  const t = dict(lang);
  // The lexicon is folded out of the words the bodies actually say; there is no
  // separate list and nothing is filled in by hand. A word nobody says does not
  // exist, and one idea can have as many words as there are groups that named it.
  const words = new Map<string, { word: string; kind: string; holders: number }>();
  for (const record of codex) {
    for (const entry of record.words) {
      const held = words.get(entry.word);
      if (held) held.holders += entry.holders;
      else words.set(entry.word, { word: entry.word, kind: entry.kind, holders: entry.holders });
    }
  }
  const vocabulary = [...words.values()].sort((a, b) => b.holders - a.holders || (a.word < b.word ? -1 : 1));
  // Sections that have no mechanism yet say so instead of pretending to be a
  // list. The lexicon is not one of them any more.
  const silentSections = [t.institutions, t.places];
  return (
    <>
      {codex.length === 0 ? (
        <div className="empty-state compact">
          <div className="empty-glyph">◇</div>
          <p>{t.emptyOntology}</p>
        </div>
      ) : (
        <>
          <div className="filter-row">
            <span className="section-title">{t.concepts}</span>
            <span className="count-pill">{codex.length}</span>
          </div>
          <ul className="technique-list">
            {codex.map((record) => (
              <TechniqueCard key={record.id} lang={lang} view={record} holders={record.holders} origin={record.origin} />
            ))}
          </ul>
          <p className="sheet-hint">{t.inventedHint}</p>
        </>
      )}
      <details className="codex-section" open={vocabulary.length > 0}>
        <summary>
          <ChevronIcon width={14} height={14} />
          <span>{t.lexicon}</span>
          <span className="count-pill">{vocabulary.length}</span>
        </summary>
        {vocabulary.length === 0 ? (
          <div className="codex-empty">{t.notYet}</div>
        ) : (
          <ul className="word-list">
            {vocabulary.map((entry) => (
              <li className="word" key={entry.word}>
                <span className="word-name">{entry.word}</span>
                {entry.kind ? <span className="word-kind">{entry.kind}</span> : null}
                <span className="word-holders">
                  {entry.holders} {entry.holders === 1 ? t.holdersOne : t.holdersMany}
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>
      {/*
        Decisions taken together (S4): what a group of bodies with the same need
        failing decided for all of them, as the chronicle recorded it. It is a
        page of history — the rows live in the chronicle — and it is not a task,
        a rule or a role: the world assigns nothing to anybody here.
      */}
      <details className="codex-section" open={collectives.length > 0}>
        <summary>
          <ChevronIcon width={14} height={14} />
          <span>{t.decisions}</span>
          <span className="count-pill">{collectives.length}</span>
        </summary>
        {collectives.length === 0 ? (
          <div className="codex-empty">{t.decisionsEmpty}</div>
        ) : (
          <>
            <ul className="word-list">
              {collectives.map((entry, i) => (
                <li className="word" key={`${entry.tick}-${i}`}>
                  <span className="word-name">{entry.action ?? '—'}</span>
                  {entry.need ? <span className="word-kind">{entry.need}</span> : null}
                  <span className="word-holders">
                    {entry.size ?? 0} {t.decisionsMinds}
                    {entry.diverged ? ` · ${entry.diverged} ${t.decisionsDiverged}` : ''}
                    {` · ${entry.via === 'model' ? t.decisionsByModel : t.decisionsByOutcome}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="sheet-hint">{t.decisionsHint}</p>
          </>
        )}
      </details>
      {silentSections.map((s) => (
        <details className="codex-section" key={s}>
          <summary>
            <ChevronIcon width={14} height={14} />
            <span>{s}</span>
            <span className="count-pill">0</span>
          </summary>
          <div className="codex-empty">{t.notYet}</div>
        </details>
      ))}
    </>
  );
}

/**
 * The inhabitants: every body in the world, with the one thing a player needs to
 * find one — its needs and what it is doing — and two ways to reach it: centre
 * the map on it, or hold the camera on it.
 *
 * The list is a window, never a task list: nothing here is assigned to the
 * player and nothing is graded.
 */
function InhabitantsDrawer({
  lang, bodies, selectedId, followingId, onSelect, onFollow, onTalk, talkingId,
}: {
  lang: Lang;
  bodies: BodyView[];
  selectedId: string | null;
  followingId: string | null;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
  onTalk: (bodyId: string) => void;
  talkingId: string | null;
}) {
  const t = dict(lang);
  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<'all' | 'child' | 'adult' | 'elder'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const alive = bodies.filter((b) => b.alive);
  const visible = bodies.filter((b) => {
    if (phase !== 'all') {
      const life = b.ageYears < 14 ? 'child' : b.ageYears > 55 ? 'elder' : 'adult';
      if (life !== phase) return false;
    }
    if (!query.trim()) return true;
    // A body has no name to search: the query matches its identity and its
    // state, which is all the world holds.
    const hay = `${b.id} ${b.sex} ${b.action} ${b.ageYears.toFixed(0)}`;
    return hay.toLowerCase().includes(query.trim().toLowerCase());
  });
  const open = bodies.find((b) => b.id === openId) ?? null;
  return (
    <>
      <div className="search-row">
        <input
          placeholder={t.search}
          aria-label={t.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="count-pill" title={t.population}>{alive.length}</span>
      </div>
      <div className="filter-row">
        {(['all', 'child', 'adult', 'elder'] as const).map((key) => (
          <button
            key={key}
            className={`chip ${phase === key ? 'active' : ''}`}
            onClick={() => setPhase(key)}
          >
            {key === 'all' ? t.lifeAll : key === 'child' ? t.lifeChild : key === 'adult' ? t.lifeAdult : t.lifeElder}
          </button>
        ))}
      </div>
      {bodies.length === 0 ? (
        <div className="empty-state">
          <div className="empty-glyph">◌</div>
          <p>{t.emptyInhabitants}</p>
        </div>
      ) : (
        <ul className="body-list">
          {visible.map((b) => {
            const life = b.ageYears < 14 ? t.lifeChild : b.ageYears > 55 ? t.lifeElder : t.lifeAdult;
            const worst = Math.min(b.water, b.energy, b.warmth, b.health);
            return (
              <li key={b.id} className={`body-row ${b.id === selectedId ? 'selected' : ''} ${b.alive ? '' : 'dead'}`}>
                <button className="body-main" onClick={() => { onSelect(b.id); setOpenId(b.id); }}>
                  <span className={`body-dot ${worst < 0.25 ? 'bad' : worst < 0.55 ? 'warn' : 'good'}`} />
                  <span className="body-lines">
                    <span className="body-line-1">
                      {b.sex === 'female' ? t.female : t.male} · {Math.floor(b.ageYears)} {t.years} · {life}
                      {b.pregnancyDays != null ? ` · ${t.pregnancy}` : ''}
                    </span>
                    <span className="body-line-2">
                      {b.alive ? actionLabel(lang, b.action) : `${t.deadNow}: ${causeLabel(lang, b.cause)}`}
                      {' · '}
                      {b.water < 0.3 ? `${t.bodyWater} ${Math.round(b.water * 100)}%` : `${Math.round(b.energy * 100)}%`}
                    </span>
                  </span>
                  <span className="body-id mono">#{b.id}</span>
                </button>
                {b.alive ? (
                  <button
                    className={`icon-btn ghost ${b.id === talkingId ? 'active' : ''}`}
                    title={t.talk}
                    aria-label={`${t.talk} #${b.id}`}
                    onClick={() => onTalk(b.id)}
                  >
                    <TalkIcon width={16} height={16} />
                  </button>
                ) : null}
                <button
                  className={`icon-btn ghost ${b.id === followingId ? 'active' : ''}`}
                  title={t.follow}
                  aria-label={`${t.follow} #${b.id}`}
                  onClick={() => onFollow(b.id === followingId ? null : b.id)}
                >
                  <TargetIconMini />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open ? (
        <BodySheet
          lang={lang}
          body={open}
          following={open.id === followingId}
          talking={open.id === talkingId}
          onFollow={() => onFollow(open.id === followingId ? null : open.id)}
          onClose={() => setOpenId(null)}
          onTalk={open.alive ? () => onTalk(open.id) : undefined}
        />
      ) : null}
    </>
  );
}

function TargetIconMini() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
      <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="10" cy="10" r="1.9" fill="currentColor" />
      <path d="M10 1.6v3.2M10 15.2v3.2M1.6 10h3.2M15.2 10h3.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

interface WillEntry {
  tick: number;
  bodyId: string;
  model: string;
  latencyMs: number;
  accepted: boolean;
  reason: string | null;
  intention: { action: string; minutes: number } | null;
}

interface WillPayload {
  status: {
    enabled: boolean;
    asked: number;
    accepted: number;
    refused: number;
    journal: number;
    cadenceMinutes: number;
    lastError: string | null;
    llm: { chain: string[][]; calls: number; ok: number; failed: number; breaker: string; lastModel: string | null };
  };
  entries: WillEntry[];
}

/**
 * The will of the world, as the administrator sees it: whether the engine is
 * allowed to ask, what it asked, what the bodies were ordered to do, and why an
 * answer was refused. No goal is written here — an order is a primitive action
 * of the body layer, never a task.
 */
function WillPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [state, setState] = useState<WillPayload | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = (): void => {
    fetch('/api/admin/will?limit=5', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => { setState(data as WillPayload); setProblem(null); })
      .catch((err: Error) => setProblem(err.message));
  };
  useEffect(() => { load(); }, []);
  return (
    <div className="panel-block">
      <div className="section-title">{t.will}</div>
      {state ? (
        <>
          <p className="sheet-hint">{state.status?.enabled ? t.willOn : t.willOff}</p>
          <div className="stat-grid two mono">
            <Stat label={t.willAsked} value={String(state.status?.asked ?? 0)} />
            <Stat label={t.willAccepted} value={String(state.status?.accepted ?? 0)} />
            <Stat label={t.willRefused} value={String(state.status?.refused ?? 0)} />
            <Stat label={t.willJournal} value={String(state.status?.journal ?? 0)} />
          </div>
          {(state.status?.llm?.chain ?? []).length ? (
            <p className="sheet-hint mono">{t.willChain}: {(state.status?.llm?.chain ?? []).map((g) => g.join(' | ')).join(' → ')}</p>
          ) : null}
          {state.status?.lastError ? <p className="sheet-cause">{t.willLastError}: {state.status.lastError}</p> : null}
          <div className="section-title">{t.willLast}</div>
          {(state.entries ?? []).length === 0 ? (
            <p className="sheet-empty">{t.willEmpty}</p>
          ) : (
            <ul className="aware-list">
              {(state.entries ?? []).map((entry) => (
                <li key={`${entry.tick}-${entry.bodyId}`} className="aware-row">
                  <span className="mono">#{entry.bodyId}</span>
                  <span>{entry.intention ? actionLabel(lang, entry.intention.action) : entry.reason ?? '—'}</span>
                  <span className="mono aware-note">{entry.model}</span>
                  <span className="mono aware-distance">{Math.round(entry.tick)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : problem ? (
        <p className="sheet-cause">{problem}</p>
      ) : null}
      <button className="chip" onClick={load}>{t.willRefresh}</button>
    </div>
  );
}


function AdminDrawer({
  lang, frame, world, user, worldAdmin, onSpeed, onReset, onExport, onRename, onOpenLlm,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  worldAdmin: boolean;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: (seed?: number) => void;
  onExport: () => void;
  onRename: (name: string) => void;
  onOpenLlm: () => void;
}) {
  const t = dict(lang);
  const [confirm, setConfirm] = useState(false);
  const [seedText, setSeedText] = useState('');
  const [seedBad, setSeedBad] = useState(false);
  const [name, setName] = useState(world?.name ?? '');
  useEffect(() => { setName(world?.name ?? ''); }, [world?.id, world?.name]);
  // Two levels of administration. The owner of this world renames it and resets
  // it; the site administrator keeps the observation tools and the will. The
  // game's own configuration is neither: it belongs to the master alone.
  const full = user?.role === 'admin';
  if (!full && !worldAdmin) {
    return <div className="empty-state"><div className="empty-glyph">⛨</div><p>{t.adminOnly}</p></div>;
  }
  return (
    <>
      {full ? (
        <>
      <div className="panel-block">
        <div className="section-title">{t.speed}</div>
        <div className="admin-speed">
          <button className="chip" onClick={() => onSpeed(world?.speed ?? 1, !world?.paused)}>
            {world?.paused ? t.play : t.pause}
          </button>
          <SpeedMenu
            speed={world?.speed ?? 1}
            paused={!!world?.paused}
            label={t.speed}
            onChange={(s) => onSpeed(s, false)}
          />
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.diagnostics}</div>
        <div className="stat-grid two mono">
          <Stat label={t.seed} value={world ? String(world.seed) : '—'} />
          <Stat label={t.tick} value={world ? String(Math.round(world.tick)) : '—'} />
          <Stat label={t.chunks} value={frame ? `${frame.drawnChunks} / ${frame.chunks}` : '—'} />
          <Stat label={t.sprites} value={frame ? String(frame.sprites) : '—'} />
          <Stat label={t.fps} value={frame ? String(frame.fps) : '—'} />
          <Stat label={t.renderer} value={frame ? frame.renderer : '—'} />
          <Stat label={t.zoom} value={frame ? `${frame.zoom}×` : '—'} />
          <Stat label={t.humanScale} value={frame ? `${Math.round(frame.humanPx)} px` : '—'} />
        </div>
      </div>

      <WillPanel lang={lang} />
        </>
      ) : null}

      {/* The gateway is the game's own configuration: only the master admin sees
          it, and the API refuses everybody else. It is not a section of this
          drawer any more — it is a window of its own, because it configures the
          engine, not the world. */}
      {user?.master ? (
        <div className="panel-block">
          <div className="section-title">{t.llmTitle}</div>
          <p className="sheet-hint">{t.llmOpenHint}</p>
          <button className="wide-btn" onClick={onOpenLlm}>{t.llmOpen}</button>
        </div>
      ) : null}

      <div className="panel-block">
        <div className="section-title">{t.renameWorld}</div>
        <div className="llm-header-row">
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            aria-label={t.renameWorld}
            placeholder={t.worldName}
          />
          <button
            className="chip"
            onClick={() => onRename(name.trim())}
            disabled={!name.trim() || name.trim() === world?.name}
          >
            {t.rename}
          </button>
        </div>
      </div>

      {full ? (
        <>
      <div className="panel-block">
        <div className="section-title">Scale</div>
        <div className="param-list">
          <div><span>TILE_PX</span><code>64 × 32</code></div>
          <div><span>LEVEL_PX</span><code>{WORLD.LEVEL_PX} px</code></div>
          <div><span>HUMAN_HEIGHT_PX</span><code>{HUMAN_HEIGHT_PX} px</code></div>
          <div><span>ZOOM_LEVELS</span><code>{ZOOM_LEVELS.join(' / ')}</code></div>
          <div><span>CHUNK_TILES</span><code>{WORLD.CHUNK_TILES}</code></div>
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.exportSnapshot}</div>
        <button className="wide-btn" onClick={onExport}>{t.exportSnapshot}</button>
      </div>
        </>
      ) : null}

      <div className="panel-block">
        <div className="section-title danger-title">{t.resetWorld}</div>
        {confirm ? (
          <div className="confirm-box">
            <p>{t.resetWarning}</p>
            {/* A reset is a new world, so it may be asked for by its seed. An
                empty field is the normal case: the server draws one and the
                confirmation names it, so a reset is never anonymous. */}
            <label className="seed-field">
              <span>{t.resetSeed}</span>
              <input
                value={seedText}
                inputMode="numeric"
                maxLength={10}
                placeholder={world ? String(world.seed) : ''}
                aria-invalid={seedBad}
                onChange={(e) => { setSeedText(e.target.value); setSeedBad(false); }}
              />
            </label>
            <p className="sheet-hint">{seedBad ? t.resetSeedInvalid : t.resetSeedHint}</p>
            <div className="confirm-actions">
              <button
                className="danger-btn"
                onClick={() => {
                  const raw = seedText.trim();
                  if (!raw) { setConfirm(false); onReset(); return; }
                  if (!/^\d+$/.test(raw) || Number(raw) > 0xffffffff) { setSeedBad(true); return; }
                  setConfirm(false);
                  onReset(Number(raw));
                }}
              >
                {t.confirmReset}
              </button>
              <button className="wide-btn ghost" onClick={() => setConfirm(false)}>{t.cancel}</button>
            </div>
          </div>
        ) : (
          <button className="wide-btn danger-outline" onClick={() => setConfirm(true)}>{t.resetWorld}</button>
        )}
      </div>
    </>
  );
}


