import { useEffect, useMemo, useState } from 'react';
import {
  PLAYER, WORLD, beltOf, brushCells, craterOf, fuelAt, groundBiasOf, groundPlaneOf, groundShapeOf, heightAt, heightWith,
  levelOfHeight, shiftVolumeM3, stormForcings, strikeAt, strokeTiles, ventOf, weatherAt,
  weatherCategory, windCompass,
  type ClimateField, type GroundMode, type WeatherCategory,
} from '@ais/world';
import type { FireLitView, ForcingView, ShiftView } from '../types';
import type { GroundPreview } from '../render/world';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import { weatherKey } from './WeatherIcon';
import { refusalText } from './refusal';

/** Where the hand is pointing: the tile the menu was opened on. */
export interface ActPoint {
  x: number;
  y: number;
}

/** What the three forms share: the world they read, and the hand they answer to. */
interface ActCommon {
  lang: Lang;
  seed: number;
  point: ActPoint;
  /** An act changed the world: reload the state now, not at the next poll. */
  onChanged: () => void;
  /** Nothing more to do here: the menu closes. */
  onDone: () => void;
}

/**
 * The three acts of a hand, each shown in the words of what it does.
 *
 * They are forms, not sliders to play with: every one of them says *what* will
 * change, *how far* it reaches and *what the world will be like afterwards*,
 * computed with the same functions the server reads at the act — so the preview
 * cannot lie about the outcome. Each act is confirmed in two steps, because all
 * three of them write into the simulated state.
 */

const FIELD_UI: Record<ClimateField, { label: string; unit: string; max: number; step: number; scale: number; start: number }> = {
  temperature: { label: 'forceTemperature', unit: 'K', max: PLAYER.FORCE_TEMP_MAX_K, step: 1, scale: 1, start: 6 },
  humidity: { label: 'forceHumidity', unit: '%', max: PLAYER.FORCE_HUMIDITY_MAX, step: 0.05, scale: 100, start: 0.2 },
  precipitation: { label: 'forcePrecipitation', unit: 'mm/h', max: PLAYER.FORCE_PRECIP_MAX_MM_H, step: 1, scale: 1, start: 8 },
  wind: { label: 'forceWind', unit: 'm/s', max: PLAYER.FORCE_WIND_MAX_MPS, step: 1, scale: 1, start: 6 },
};

/** A confirmation button that says the act twice: once to ask, once to do. */
function ConfirmButton({
  confirm, busy, label, confirmLabel, onAct,
}: { confirm: boolean; busy: boolean; label: string; confirmLabel: string; onAct: () => void }) {
  return (
    <button
      className={confirm ? 'danger-btn act-apply' : 'primary-btn wide act-apply'}
      onClick={onAct}
      disabled={busy}
    >
      {confirm ? confirmLabel : label}
    </button>
  );
}

export function WeatherForm({
  lang, seed, point, minute, forcings, onChanged, onDone, onPreview,
}: ActCommon & {
  /** The minute the map drew, in the units `weatherAt` takes. */
  minute: number;
  /** The changes in force: the air as it is includes them. */
  forcings: ForcingView[];
  /** The ring on the map, where the change will land. */
  onPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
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

  useEffect(() => {
    onPreview({ x: point.x, y: point.y, radiusTiles: global ? null : radius });
    return () => onPreview(null);
  }, [point.x, point.y, radius, global, onPreview]);

  const ui = FIELD_UI[field];
  const before = useMemo(
    () => weatherAt(seed, minute, point.x, point.y, undefined, forcings),
    [seed, minute, point.x, point.y, forcings],
  );
  // And as it would be with this hand too, at full strength: the preview shows
  // what the act reaches, not the ramp on the way there.
  const after = useMemo(() => {
    const probe = {
      id: 'preview', field, delta, x: point.x, y: point.y,
      radiusTiles: global ? null : radius,
      from: minute - 1e6, until: minute + 1e6, by: 'preview',
    };
    return weatherAt(seed, minute, point.x, point.y, undefined, [...forcings, probe]);
  }, [seed, minute, point.x, point.y, field, delta, radius, global, forcings]);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.force({
        field, delta, x: point.x, y: point.y,
        radiusTiles: global ? null : radius,
        minutes,
      });
      const b = Math.round(result.before.temperature);
      const a = Math.round(result.after.temperature);
      setMsg(t.weatherDone
        .replace('{from}', `${b}° ${t[`weather${result.before.category.charAt(0).toUpperCase()}${result.before.category.slice(1)}`] ?? result.before.category}`)
        .replace('{to}', `${a}° ${t[`weather${result.after.category.charAt(0).toUpperCase()}${result.after.category.slice(1)}`] ?? result.after.category}`));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.weatherRefused));
    } finally {
      setBusy(false);
    }
  };

  const shown = (f: ClimateField): string => {
    const cfg = FIELD_UI[f];
    const v = delta * cfg.scale;
    const rounded = cfg.scale === 100 ? Math.round(v) : Math.round(v * 10) / 10;
    const unit = cfg.scale === 100 ? '%' : cfg.unit;
    return `${rounded > 0 ? '+' : ''}${rounded} ${unit}`;
  };

  return (
    <div className="act-form">
      <p className="act-hint">{t.weatherHint}</p>

      <label className="act-row">
        <span>{t.weatherWhat}</span>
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
            <option key={f} value={f}>{t[FIELD_UI[f].label]}</option>
          ))}
        </select>
      </label>

      <label className="act-row">
        <span>{t.weatherHowMuch}</span>
        <input
          type="range"
          min={-ui.max}
          max={ui.max}
          step={ui.step}
          value={delta}
          onChange={(e) => { setDelta(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{shown(field)}</b>
      </label>

      <label className="act-row">
        <span>{t.weatherRadius}</span>
        <input
          type="range"
          min={PLAYER.FORCE_RADIUS_MIN_TILES}
          max={PLAYER.FORCE_RADIUS_MAX_TILES}
          step={2}
          value={radius}
          disabled={global}
          onChange={(e) => { setRadius(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{global ? t.weatherWholePlanet : `${radius} ${t.tiles}`}</b>
      </label>

      <label className="act-check">
        <input type="checkbox" checked={global} onChange={(e) => { setGlobal(e.target.checked); setConfirm(false); }} />
        <span>{t.weatherWholePlanet}</span>
      </label>

      <label className="act-row">
        <span>{t.weatherDuration}</span>
        <select value={minutes} onChange={(e) => { setMinutes(Number(e.target.value)); setConfirm(false); }}>
          {[30, 60, 180, 360, PLAYER.FORCE_MINUTES_MAX].map((m) => (
            <option key={m} value={m}>{m >= 60 ? `${m / 60} h` : `${m} min`}</option>
          ))}
        </select>
      </label>

      <div className="act-preview">
        <span>{t.weatherNow}</span>
        <b>{Math.round(before.temperature)}° {t[weatherKey(weatherCategory(before))]}</b>
        <span className="act-arrow">→</span>
        <b>{Math.round(after.temperature)}° {t[weatherKey(weatherCategory(after))]}</b>
      </div>

      <ConfirmButton confirm={confirm} busy={busy} label={t.weatherApply} confirmLabel={t.weatherConfirm} onAct={() => void apply()} />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}

/**
 * A storm: the one field a hand gives to weather that *travels*.
 *
 * It is not a weather picker. The form asks for a strength, a radius and a
 * life, and says what the air of this place will do with them — the storm goes
 * where the wind already goes, at a pace the wind gives it, and nothing here can
 * choose a path. What the screen shows before the act is the air at the tile the
 * hand points at, now and under the storm's full strength.
 */
export function StormForm({
  lang, seed, point, minute, forcings, onChanged, onDone, onPreview,
}: ActCommon & {
  minute: number;
  forcings: ForcingView[];
  onPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
}) {
  const t = dict(lang);
  const [strength, setStrength] = useState<number>(PLAYER.STORM_STRENGTH);
  const [radius, setRadius] = useState<number>(PLAYER.STORM_RADIUS_TILES);
  const [minutes, setMinutes] = useState<number>(PLAYER.STORM_MINUTES);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    onPreview({ x: point.x, y: point.y, radiusTiles: radius });
    return () => onPreview(null);
  }, [point.x, point.y, radius, onPreview]);

  const air = useMemo(
    () => weatherAt(seed, minute, point.x, point.y, undefined, forcings),
    [seed, minute, point.x, point.y, forcings],
  );
  // Where it would go is the wind's answer; the screen reads out the same
  // numbers the act will, from the same function — a preview that disagreed
  // with the act would be a second truth.
  const pace = Math.min(
    WORLD.STORM_DRIFT_MAX_TILES_H,
    Math.max(WORLD.STORM_DRIFT_FLOOR_TILES_H, air.windSpeed * WORLD.STORM_DRIFT_TILES_PER_MPS_H),
  );
  const before = air;
  const after = useMemo(() => {
    const probe = stormForcings({
      id: 'preview',
      x: point.x,
      y: point.y,
      from: minute - 1e6,
      until: minute + 1e6,
      radiusTiles: radius,
      strength,
      // A probe stands still: what it shows is the air **when the storm is over
      // this place**, not where the storm will be when it has travelled. The
      // pace is printed below, and it is the same number the act will get.
      driftTilesPerHour: 0,
      bearing: air.windDir + Math.PI,
      by: 'preview',
    });
    return weatherAt(seed, minute, point.x, point.y, undefined, [...forcings, ...probe]);
  }, [seed, minute, point.x, point.y, strength, radius, air.windDir, pace, forcings]);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.storm({ x: point.x, y: point.y, strength, radiusTiles: radius, minutes });
      setMsg(t.stormDone
        .replace('{now}', `${Math.round(result.before.temperature)}° ${t[weatherKey(result.before.category as WeatherCategory)] ?? result.before.category}`)
        .replace('{after}', `${Math.round(result.after.temperature)}° ${t[weatherKey(result.after.category as WeatherCategory)] ?? result.after.category}`));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.stormRefused));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="act-form">
      <p className="act-hint">{t.stormHint}</p>

      <label className="act-row">
        <span>{t.stormStrength}</span>
        <input
          type="range"
          min={PLAYER.STORM_STRENGTH_MIN}
          max={PLAYER.STORM_STRENGTH_MAX}
          step={0.05}
          value={strength}
          onChange={(e) => { setStrength(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{Math.round(strength * 100)}%</b>
      </label>

      <label className="act-row">
        <span>{t.stormRadius}</span>
        <input
          type="range"
          min={PLAYER.STORM_RADIUS_MIN_TILES}
          max={PLAYER.STORM_RADIUS_MAX_TILES}
          step={2}
          value={radius}
          onChange={(e) => { setRadius(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{radius} {t.tiles}</b>
      </label>

      <label className="act-row">
        <span>{t.stormDuration}</span>
        <select value={minutes} onChange={(e) => { setMinutes(Number(e.target.value)); setConfirm(false); }}>
          {[60, 180, 240, 480, PLAYER.STORM_MINUTES_MAX].map((m) => (
            <option key={m} value={m}>{m >= 60 ? `${m / 60} h` : `${m} min`}</option>
          ))}
        </select>
      </label>

      <div className="act-preview">
        <span>{t.weatherNow}</span>
        <b>{Math.round(before.temperature)}° {t[weatherKey(weatherCategory(before))]}</b>
        <span className="act-arrow">→</span>
        <b>{Math.round(after.temperature)}° {t[weatherKey(weatherCategory(after))]}</b>
      </div>
      <p className="act-hint">
        {t.stormTravels
          .replace('{pace}', String(Math.round(pace)))
          .replace('{dir}', windCompass(air.windDir + Math.PI))}
      </p>

      <ConfirmButton confirm={confirm} busy={busy} label={t.stormApply} confirmLabel={t.stormConfirm} onAct={() => void apply()} />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}

/**
 * A fall from the sky: one number, and a world that derives the rest.
 *
 * The form asks for the energy — on a logarithmic slider, because an impact
 * spans five orders of magnitude and a linear one would make every act the same
 * act — and then *shows what that energy is*: the radius of the crater, how deep
 * the ground goes, how far the blast reaches and how many fronts it could light.
 * Every one of those numbers comes from `craterOf`, the same function the act and
 * the server read, so the form cannot promise a crater the world will not dig.
 */
export function MeteorForm({
  lang, seed, point, minute, onChanged, onDone, onPreview,
}: ActCommon & {
  minute: number;
  onPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
}) {
  const t = dict(lang);
  const [exp, setExp] = useState<number>(Math.log10(PLAYER.FALL_ENERGY_T));
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const energyT = Math.round(10 ** exp);
  const crater = useMemo(() => craterOf(energyT), [energyT]);

  useEffect(() => {
    onPreview({ x: point.x, y: point.y, radiusTiles: Math.max(1, Math.round(crater.blastRadiusTiles)) });
    return () => onPreview(null);
  }, [point.x, point.y, crater.blastRadiusTiles, onPreview]);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.meteor({ x: point.x, y: point.y, energyT });
      setMsg(t.fallDone
        .replace('{depth}', String(Math.round(result.crater.depthM)))
        .replace('{n}', String(result.hits.length))
        .replace('{fires}', String(result.fires.length)));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.fallRefused));
    } finally {
      setBusy(false);
    }
  };

  const metres = (tiles: number): number => Math.round(tiles * WORLD.TILE_METRES);

  return (
    <div className="act-form">
      <p className="act-hint">{t.fallHint}</p>

      <label className="act-row">
        <span>{t.fallEnergy}</span>
        <input
          type="range"
          min={Math.log10(PLAYER.FALL_ENERGY_MIN_T)}
          max={Math.log10(PLAYER.FALL_ENERGY_MAX_T)}
          step={0.05}
          value={exp}
          onChange={(e) => { setExp(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{energyT >= 1_000 ? `${Math.round(energyT / 1_000)} kt` : `${energyT} t`}</b>
      </label>

      <div className="act-preview">
        <span>{t.fallCrater}</span>
        <b>{Math.round(crater.radiusTiles * 10) / 10} {t.tiles} · {metres(crater.radiusTiles)} m</b>
      </div>
      <div className="act-preview">
        <span>{t.fallDepth}</span>
        <b>{Math.round(crater.depthM)} m</b>
        <span className="act-arrow">·</span>
        <span>{t.fallBlast}</span>
        <b>{metres(crater.blastRadiusTiles)} m</b>
      </div>
      <p className="act-hint">{t.fallFires.replace('{n}', String(WORLD.FALL_FIRES_MAX))}</p>

      <ConfirmButton confirm={confirm} busy={busy} label={t.fallApply} confirmLabel={t.fallConfirm} onAct={() => void apply()} />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}


/**
 * The five verbs of the tool, in the order a hand meets them.
 *
 * The labels are the acts themselves and nothing cultural: the ground goes down,
 * comes up, is levelled, filled or raked. Which one a player needs is the
 * world's question, not the interface's — so all five are always here, and the
 * form shows only the numbers that verb actually reads.
 */
const GROUND_VERBS: Array<{ mode: GroundMode; label: (t: ReturnType<typeof dict>) => string }> = [
  { mode: 'dig', label: (t) => t.groundDig },
  { mode: 'raise', label: (t) => t.groundRaise },
  { mode: 'level', label: (t) => t.groundLevelMode },
  { mode: 'fill', label: (t) => t.groundFillMode },
  { mode: 'smooth', label: (t) => t.groundSmoothMode },
];

/**
 * A rupture: a line of ground that moves, one side down and the other up.
 *
 * The hand gives two numbers — how far the ground slips and how long the line
 * runs — and the form says what those numbers mean in the world: the belt the
 * slip opens, the two ends of the line and the strike the **ground** chose,
 * read with `strikeAt`, the same function the act reads on the server. It is not
 * a crater and the form does not pretend otherwise: nothing is taken out of the
 * world here, the two sides of the line carry the same volume in opposite
 * signs, so the preview talks about a scarp and not about a hole.
 */
export function QuakeForm({
  lang, seed, point, onChanged, onDone,
}: ActCommon) {
  const t = dict(lang);
  const [throwM, setThrow] = useState<number>(PLAYER.FAULT_THROW_M);
  const [lengthTiles, setLength] = useState<number>(PLAYER.FAULT_LENGTH_TILES);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // The strike is the ground's answer: the form reads the same field the act
  // reads, so what it promises is the line the world will break.
  const strike = useMemo(() => strikeAt(seed, point.x, point.y), [seed, point.x, point.y]);
  const belt = useMemo(() => beltOf(throwM), [throwM]);
  const bearingDeg = Math.round((((strike * 180) / Math.PI) % 360 + 360) % 360);
  const half = lengthTiles / 2;
  const ends = {
    ax: Math.round(point.x - Math.cos(strike) * half),
    ay: Math.round(point.y - Math.sin(strike) * half),
    bx: Math.round(point.x + Math.cos(strike) * half),
    by: Math.round(point.y + Math.sin(strike) * half),
  };
  const metres = (tiles: number): number => Math.round(tiles * WORLD.TILE_METRES);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.quake({ x: point.x, y: point.y, throwM, lengthTiles });
      setMsg(t.quakeDone
        .replace('{tiles}', String(Math.round(result.quake.lengthTiles)))
        .replace('{m}', String(Math.round(result.field.throwM)))
        .replace('{n}', String(result.hits.length)));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.quakeRefused));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="act-form">
      <p className="act-hint">{t.quakeHint}</p>

      <label className="act-row">
        <span>{t.quakeSlip}</span>
        <input
          type="range"
          min={PLAYER.FAULT_THROW_MIN_M}
          max={PLAYER.FAULT_THROW_MAX_M}
          step={0.1}
          value={throwM}
          onChange={(e) => { setThrow(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{Math.round(throwM * 10) / 10} m</b>
      </label>

      <label className="act-row">
        <span>{t.quakeLength}</span>
        <input
          type="range"
          min={PLAYER.FAULT_LENGTH_MIN_TILES}
          max={PLAYER.FAULT_LENGTH_MAX_TILES}
          step={1}
          value={lengthTiles}
          onChange={(e) => { setLength(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{lengthTiles} {t.tiles} · {metres(lengthTiles)} m</b>
      </label>

      <div className="act-preview">
        <span>{t.quakeStrike}</span>
        <b>{bearingDeg}°</b>
        <span className="act-arrow">·</span>
        <span>{t.quakeBelt}</span>
        <b>{Math.round(belt.widthTiles * 10) / 10} {t.tiles}</b>
      </div>
      <div className="act-preview">
        <span>{t.quakeEnds}</span>
        <b>({ends.ax}, {ends.ay}) → ({ends.bx}, {ends.by})</b>
      </div>
      <p className="act-hint">{t.quakeSides.replace('{m}', String(Math.round(throwM * 5) / 10))}</p>

      <ConfirmButton confirm={confirm} busy={busy} label={t.quakeApply} confirmLabel={t.quakeConfirm} onAct={() => void apply()} />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}

/**
 * A vent: matter that **arrives** as well as leaves.
 *
 * The hand gives one number — how much matter comes to the surface — and the
 * form says what that number means in the world: the cone it builds, the summit
 * hollow it cuts into its own top, the apron that runs out, and the ground it is
 * open above. It is not a hole and the form does not pretend otherwise: a hole
 * takes from one place and lays it on another, a rupture moves one side down and
 * the other up, and this is the only one of the three where the ground **gains**
 * — from below, and the form says how much went up and how much came back down.
 *
 * Every number is read with `ventOf`, the same function the server records the
 * act with, so the preview cannot promise a mountain the world will not build.
 */
export function EruptForm({
  lang, seed, point, onChanged, onDone, onPreview,
}: ActCommon & {
  onPreview: (preview: { x: number; y: number; radiusTiles: number | null } | null) => void;
}) {
  const t = dict(lang);
  const [liftedM3, setLifted] = useState<number>(PLAYER.ERUPT_M3);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const field = useMemo(
    () => ventOf({ x: point.x, y: point.y, liftedM3, tick: 0, by: '' }, seed),
    [seed, point.x, point.y, liftedM3],
  );
  const here = heightAt(seed, point.x, point.y);

  // The ring on the ground is the cone's own foot, which is the ground the vent
  // will really stand on: a preview that drew the apron's reach would promise a
  // patch of mountain the act does not build.
  useEffect(() => {
    onPreview({ x: point.x, y: point.y, radiusTiles: Math.max(1, Math.round(field.coneTiles)) });
    return () => onPreview(null);
  }, [point.x, point.y, field.coneTiles, onPreview]);
  const volume = (v: number): string => (v >= 1_000_000
    ? `${Math.round(v / 100_000) / 10}M m³`
    : `${Math.round(v / 1_000)}k m³`);
  const metres = (tiles: number): number => Math.round(tiles * WORLD.TILE_METRES);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.erupt({ x: point.x, y: point.y, liftedM3 });
      setMsg(t.eruptDone
        .replace('{m}', String(Math.round(result.field.coneM)))
        .replace('{tiles}', String(Math.round(result.field.coneTiles)))
        .replace('{n}', String(result.hits.length)));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.eruptRefused));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="act-form">
      <p className="act-hint">{t.eruptHint}</p>

      <label className="act-row">
        <span>{t.eruptVolume}</span>
        <input
          type="range"
          min={Math.log10(PLAYER.ERUPT_M3_MIN)}
          max={Math.log10(PLAYER.ERUPT_M3_MAX)}
          step={0.02}
          value={Math.log10(liftedM3)}
          onChange={(e) => { setLifted(10 ** Number(e.target.value)); setConfirm(false); }}
        />
        <b>{volume(liftedM3)}</b>
      </label>

      <div className="act-preview">
        <span>{t.eruptCone}</span>
        <b>{Math.round(field.coneM)} m ↑ · {metres(field.coneTiles)} m</b>
      </div>
      <div className="act-preview">
        <span>{t.eruptHollow}</span>
        <b>−{Math.round(field.craterM)} m</b>
        <span className="act-arrow">·</span>
        <span>{t.eruptGround}</span>
        <b>{Math.round(here)} → {Math.round(here + field.coneM - field.craterM)} m</b>
      </div>
      <div className="act-preview">
        <span>{t.eruptApron}</span>
        <b>{metres(field.flowTiles)} m</b>
      </div>
      <p className="act-hint">{t.eruptLedger}</p>

      <ConfirmButton confirm={confirm} busy={busy} label={t.eruptApply} confirmLabel={t.eruptConfirm} onAct={() => void apply()} />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}

export function GroundForm({
  lang, seed, point, ground, stroke, onChanged, onDone, onPreview, onBrush, onClearStroke,
}: ActCommon & {
  /** The moved ground the state reports: the field the preview stands on. */
  ground: ShiftView[];
  /** The path the hand has drawn on the map, flat `[x, y, …]` tiles. */
  stroke: number[] | null;
  onPreview: (preview: GroundPreview | null) => void;
  /** The brush is in the hand: a press on the map paints instead of panning. */
  onBrush: (on: boolean) => void;
  onClearStroke: () => void;
}) {
  const t = dict(lang);
  const [radius, setRadius] = useState<number>(PLAYER.BRUSH_RADIUS_TILES);
  const [depth, setDepth] = useState<number>(PLAYER.SHIFT_DEPTH_M);
  const [spread, setSpread] = useState<number>(PLAYER.SHIFT_SPREAD_TILES);
  const [strength, setStrength] = useState<number>(PLAYER.BRUSH_STRENGTH);
  const [mode, setMode] = useState<GroundMode>('dig');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // On a phone this form is a tool drawn over the ground it will change, and the
  // sheet must leave the map wide enough for a finger to paint on: with the
  // explanation always open it took 697 of 844 px and no stroke could begin at
  // all (measured on a 390×844 capture). On a desk there is room, and it stays
  // open; the fold is there in both, so nothing is lost on either.
  const [help, setHelp] = useState<boolean>(
    () => (typeof window === 'undefined' ? true : window.innerWidth >= 620),
  );

  // The brush is in the hand for as long as this form is open, and the map goes
  // back to being a map when it closes.
  useEffect(() => {
    onBrush(true);
    return () => onBrush(false);
  }, [onBrush]);

  // The footprint is the stroke grown by the brush's width, through the same
  // function the server uses: what the map draws is what the act will take.
  const cells = useMemo(
    () => (stroke && stroke.length >= 2 ? brushCells(strokeTiles(stroke), radius) : null),
    [stroke, radius],
  );
  const tiles = cells ? cells.length / 2 : 0;

  /** A levelling, a filling and a rake have no depth: the ground decides. */
  const reads = mode === 'level' || mode === 'fill' || mode === 'smooth';

  // The act as the world would record it, with the plane and the rake's bias
  // read by the **same** functions the server reads them with: a preview that
  // took its own plane would promise a terrace the act does not build.
  const probe = useMemo<ShiftView | null>(() => {
    if (!cells || !cells.length) return null;
    // How wide the act is, by the same rule the server reads: the half-diagonal
    // of the footprint's box. It is the record's span, not the shape's size.
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
    for (let i = 0; i < cells.length; i += 2) {
      if (cells[i] < minX) minX = cells[i];
      if (cells[i] > maxX) maxX = cells[i];
      if (cells[i + 1] < minY) minY = cells[i + 1];
      if (cells[i + 1] > maxY) maxY = cells[i + 1];
    }
    const span = Math.max(1, Math.round(Math.hypot(maxX - minX, maxY - minY) / 2));
    const base: ShiftView = {
      id: 'preview', x: cells[0], y: cells[1], radiusTiles: span,
      dropM: reads ? 0 : depth, spreadTiles: spread, tick: 0, by: 'preview', cells, mode,
    };
    if (mode === 'level' || mode === 'fill') {
      const plane = groundPlaneOf(mode, seed, ground, cells);
      if (plane != null) base.planeM = plane;
    }
    if (mode === 'smooth') {
      base.strength = strength;
      base.biasM = groundBiasOf(seed, ground, cells);
    }
    base.volumeM3 = shiftVolumeM3(seed, ground, base);
    return base;
  }, [cells, seed, ground, depth, spread, mode, strength, reads]);

  const preview = useMemo(() => {
    if (!probe) return null;
    const n = probe.cells!.length / 2;
    let sx = 0; let sy = 0;
    for (let i = 0; i < probe.cells!.length; i += 2) { sx += probe.cells![i]; sy += probe.cells![i + 1]; }
    const cx = Math.round(sx / n);
    const cy = Math.round(sy / n);
    const before = heightWith(seed, cx, cy, ground);
    const shape = groundShapeOf(seed, probe);
    const after = heightWith(seed, cx, cy, [...ground, probe]);
    return {
      centre: { x: cx, y: cy },
      deposit: { x: Math.round(shape.depositX), y: Math.round(shape.depositY) },
      planeM: probe.planeM ?? null,
      before,
      after,
      volumeM3: Math.round(probe.volumeM3 ?? shape.volumeM3),
      areaM2: Math.round(n * WORLD.TILE_METRES * WORLD.TILE_METRES),
    };
  }, [seed, probe, ground]);

  useEffect(() => {
    if (!probe) {
      onPreview(null);
      return;
    }
    onPreview({
      x: probe.x, y: probe.y, radiusTiles: probe.radiusTiles, spreadTiles: spread,
      cells: probe.cells, mode,
    });
  }, [probe, spread, mode, onPreview]);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!stroke || !cells) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.ground({
        x: cells[0], y: cells[1], depthM: depth, spreadTiles: spread,
        stroke, brushRadius: radius, mode, ...(mode === 'smooth' ? { strength } : {}),
      });
      const said = mode === 'raise' ? t.groundRaisedDone
        : mode === 'level' ? t.groundLevelDone
          : mode === 'fill' ? t.groundFillDone
            : mode === 'smooth' ? t.groundSmoothDone
              : t.groundDone;
      setMsg(said
        .replace('{from}', `${result.before.height}`)
        .replace('{to}', `${result.after.height}`)
        .replace('{deposit}', `${result.deposit.height}`));
      setConfirm(false);
      onClearStroke();
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.groundRefused));
    } finally {
      setBusy(false);
    }
  };

  const hint = mode === 'level' ? t.groundLevelHint
    : mode === 'fill' ? t.groundFillHint
      : mode === 'smooth' ? t.groundSmoothHint
        : t.groundHint;

  return (
    <div className="act-form">
      <details className="act-help" open={help} onToggle={(e) => setHelp(e.currentTarget.open)}>
        <summary>{t.groundHow}</summary>
        <p className="act-hint">{hint}</p>
        <p className="act-hint">{t.groundPaintHint}</p>
      </details>

      <div className="act-row">
        <span>{t.groundMode}</span>
        <div className="act-modes" role="group" aria-label={t.groundMode}>
          {GROUND_VERBS.map((verb) => (
            <button
              key={verb.mode}
              type="button"
              className={mode === verb.mode ? 'pair-btn active' : 'pair-btn'}
              aria-pressed={mode === verb.mode}
              onClick={() => { setMode(verb.mode); setConfirm(false); }}
            >{verb.label(t)}</button>
          ))}
        </div>
      </div>

      <label className="act-row">
        <span>{t.groundBrush}</span>
        <input
          type="range"
          min={PLAYER.BRUSH_RADIUS_MIN_TILES}
          max={PLAYER.BRUSH_RADIUS_MAX_TILES}
          step={1}
          value={radius}
          onChange={(e) => { setRadius(Number(e.target.value)); setConfirm(false); }}
        />
        <b>{radius} {radius === 1 ? t.tile : t.tiles}</b>
      </label>

      {reads ? null : (
        <label className="act-row">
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
      )}

      {mode === 'smooth' ? (
        <label className="act-row">
          <span>{t.groundStrength}</span>
          <input
            type="range"
            min={PLAYER.BRUSH_STRENGTH_MIN}
            max={PLAYER.BRUSH_STRENGTH_MAX}
            step={0.05}
            value={strength}
            onChange={(e) => { setStrength(Number(e.target.value)); setConfirm(false); }}
          />
          <b>{Math.round(strength * 100)}%</b>
        </label>
      ) : null}

      {mode === 'level' || mode === 'smooth' ? null : (
        <label className="act-row">
          <span>{t.groundSpread}</span>
          <input
            type="range"
            min={PLAYER.SHIFT_SPREAD_MIN_TILES}
            max={PLAYER.SHIFT_SPREAD_MAX_TILES}
            step={2}
            value={spread}
            onChange={(e) => { setSpread(Number(e.target.value)); setConfirm(false); }}
          />
          <b>{spread} {spread === 1 ? t.tile : t.tiles}</b>
        </label>
      )}

      {preview && tiles > 0 ? (
        <div className="act-preview">
          <span>{Math.round(preview.before)} m</span>
          <span className="act-arrow">→</span>
          <b>{Math.round(preview.after)} m</b>
          {preview.planeM != null ? (
            <span>{t.groundPlane} {Math.round(preview.planeM)} m</span>
          ) : (
            <span>{t.groundLevel} {levelOfHeight(preview.after)}</span>
          )}
          <span>{tiles.toLocaleString()} {tiles === 1 ? t.tile : t.tiles} · {preview.areaM2.toLocaleString()} m²</span>
          <span>{t.groundVolume}: ≈ {preview.volumeM3.toLocaleString()} m³</span>
        </div>
      ) : (
        <div className="act-preview empty">{t.groundNoStroke}</div>
      )}

      {tiles > 0 ? (
        <button className="wide-btn ghost" onClick={() => { onClearStroke(); setConfirm(false); }}>{t.groundClear}</button>
      ) : null}

      <ConfirmButton
        confirm={confirm}
        busy={busy || tiles === 0}
        label={t.groundApply}
        confirmLabel={t.groundConfirm}
        onAct={() => void apply()}
      />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}

/**
 * The ground of a place, set alight.
 *
 * The form does not choose the size of the fire: it gives a place, and shows
 * what the place will do with a spark — what grows there, which way the wind
 * will carry the flames and how dry the air is — read from the same `fuelAt` and
 * `weatherAt` the server reads. How far it runs is the world's answer, minute
 * after minute, not a slider.
 */
export function FireForm({
  lang, seed, point, minute, onChanged, onDone, onPreview,
}: ActCommon & {
  minute: number;
  onPreview: (preview: { x: number; y: number } | null) => void;
}) {
  const t = dict(lang);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    onPreview({ x: point.x, y: point.y });
    return () => onPreview(null);
  }, [point.x, point.y, onPreview]);

  const preview = useMemo(() => ({
    fuel: fuelAt(seed, point.x, point.y),
    air: weatherAt(seed, minute, point.x, point.y),
  }), [seed, point.x, point.y, minute]);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result: FireLitView = await api.fire({ x: point.x, y: point.y });
      setMsg(t.fireDone
        .replace('{fuel}', `${Math.round(result.fuel * 100)}%`)
        .replace('{wind}', `${result.windSpeed}`)
        .replace('{humidity}', `${Math.round(result.humidity * 100)}%`));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.fireRefused));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="act-form">
      <p className="act-hint">{t.fireHint}</p>

      <div className="act-preview">
        <span>{t.fireFuel} {Math.round(preview.fuel * 100)}%</span>
        <span>{t.fireWind} {preview.air.windSpeed.toFixed(0)} m/s</span>
        <span>{t.humidity} {Math.round(preview.air.humidity * 100)}%</span>
        <b>{preview.fuel < 0.1 ? t.fireNoFuel : t.fireCanCatch}</b>
      </div>

      <ConfirmButton confirm={confirm} busy={busy} label={t.fireApply} confirmLabel={t.fireConfirm} onAct={() => void apply()} />
      {msg ? <div className="act-msg">{msg}</div> : null}
      <button className="wide-btn ghost act-back" onClick={onDone}>{t.close}</button>
    </div>
  );
}
