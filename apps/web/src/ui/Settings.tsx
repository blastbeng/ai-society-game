import { dict, type Lang } from '../i18n';
import { CloseIcon } from './Icons';

export interface LayerSettings {
  weather: boolean;
  clouds: boolean;
  shadows: boolean;
  minimap: boolean;
  /** The badges over the heads: what each body is doing, drawn on the map. */
  badges: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onLang: (lang: Lang) => void;
  reducedMotion: boolean;
  onReducedMotion: (v: boolean) => void;
  layers: LayerSettings;
  onLayers: (layers: LayerSettings) => void;
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint ? <span className="toggle-hint">{hint}</span> : null}
      </span>
      <button
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'on' : ''}`}
        onClick={() => onChange(!checked)}
        type="button"
      >
        <span className="knob" />
      </button>
    </label>
  );
}

export function Settings({ open, onClose, lang, onLang, reducedMotion, onReducedMotion, layers, onLayers }: Props) {
  const t = dict(lang);
  if (!open) return null;
  return (
    <div className="modal-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="settings-card" role="dialog" aria-modal="true" aria-label={t.settings}>
        <div className="drawer-head">
          <div>
            <div className="eyebrow">{t.settings}</div>
            <div className="drawer-title">{t.layers}</div>
          </div>
          <button className="icon-btn ghost" onClick={onClose} aria-label={t.close}><CloseIcon /></button>
        </div>
        <div className="settings-body">
          <div className="settings-group">
            <div className="section-title">{t.language}</div>
            <div className="segmented">
              <button className={lang === 'en' ? 'active' : ''} onClick={() => onLang('en')}>English</button>
              <button className={lang === 'it' ? 'active' : ''} onClick={() => onLang('it')}>Italiano</button>
            </div>
          </div>
          <div className="settings-group">
            <div className="section-title">{t.layers}</div>
            <Toggle checked={layers.weather} onChange={(v) => onLayers({ ...layers, weather: v })} label={t.weatherEffects} />
            <Toggle checked={layers.clouds} onChange={(v) => onLayers({ ...layers, clouds: v })} label={t.cloudLayer} />
            <Toggle checked={layers.shadows} onChange={(v) => onLayers({ ...layers, shadows: v })} label={t.shadows} />
            <Toggle checked={layers.minimap} onChange={(v) => onLayers({ ...layers, minimap: v })} label={t.minimap} />
            <Toggle checked={layers.badges} onChange={(v) => onLayers({ ...layers, badges: v })} label={t.actionBadges} />
          </div>
          <div className="settings-group">
            <div className="section-title">{t.accessibility}</div>
            <Toggle checked={reducedMotion} onChange={onReducedMotion} label={t.reduceMotion} />
          </div>
          <div className="settings-note">{t.controls}</div>
        </div>
      </div>
    </div>
  );
}
