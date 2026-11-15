import { useEffect, useMemo, useState } from 'react';
import {
  PLAYER, fuelAt, groundShapeOf, heightWith, levelOfHeight, weatherAt, weatherCategory,
  type ClimateField,
} from '@ais/world';
import type { FireLitView, ForcingView, ShiftView } from '../types';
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

export function GroundForm({
  lang, seed, point, ground, onChanged, onDone, onPreview,
}: ActCommon & {
  /** The moved ground the state reports: the field the preview stands on. */
  ground: ShiftView[];
  onPreview: (preview: { x: number; y: number; radiusTiles: number; spreadTiles: number } | null) => void;
}) {
  const t = dict(lang);
  const [radius, setRadius] = useState<number>(PLAYER.SHIFT_RADIUS_TILES);
  const [depth, setDepth] = useState<number>(PLAYER.SHIFT_DEPTH_M);
  const [spread, setSpread] = useState<number>(PLAYER.SHIFT_SPREAD_TILES);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    onPreview({ x: point.x, y: point.y, radiusTiles: radius, spreadTiles: spread });
    return () => onPreview(null);
  }, [point.x, point.y, radius, spread, onPreview]);

  // The ground as it is and as it would be: the same two functions the server
  // reads, on the same moved ground the state reports.
  const preview = useMemo(() => {
    const before = heightWith(seed, point.x, point.y, ground);
    const probe: ShiftView = {
      id: 'preview', x: point.x, y: point.y,
      radiusTiles: radius, dropM: depth, spreadTiles: spread, tick: 0, by: 'preview',
    };
    const shape = groundShapeOf(seed, probe);
    const after = heightWith(seed, point.x, point.y, [...ground, probe]);
    return { before, after, volumeM3: Math.round(shape.volumeM3) };
  }, [seed, point.x, point.y, radius, depth, spread, ground]);

  const apply = async (): Promise<void> => {
    if (busy) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const result = await api.ground({ x: point.x, y: point.y, radiusTiles: radius, depthM: depth, spreadTiles: spread });
      setMsg(t.groundDone
        .replace('{from}', `${result.before.height}`)
        .replace('{to}', `${result.after.height}`)
        .replace('{deposit}', `${result.deposit.height}`));
      setConfirm(false);
      onChanged();
    } catch (err) {
      setMsg(refusalText(lang, err, t.groundRefused));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="act-form">
      <p className="act-hint">{t.groundHint}</p>

      <label className="act-row">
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
        <b>{spread} {t.tiles}</b>
      </label>

      <div className="act-preview">
        <span>{Math.round(preview.before)} m</span>
        <span className="act-arrow">→</span>
        <b>{Math.round(preview.after)} m</b>
        <span>{t.groundLevel} {levelOfHeight(preview.after)}</span>
        <span>{t.groundVolume}: ≈ {preview.volumeM3.toLocaleString()} m³</span>
      </div>

      <ConfirmButton confirm={confirm} busy={busy} label={t.groundApply} confirmLabel={t.groundConfirm} onAct={() => void apply()} />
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
