import type { BodyView } from '../types';
import { dict, type Lang } from '../i18n';
import { CloseIcon, TargetIcon } from './Icons';

/**
 * The inhabitant sheet: what a body *is*, not what it decides.
 *
 * Needs, temperature, wounds, and the one action it is carrying out. No goal is
 * written here, nothing is asked of the player: this is a window on a living
 * body, and the only action it offers is to keep the camera on it.
 */
export function actionLabel(lang: Lang, action: string): string {
  const t = dict(lang);
  const map: Record<string, string> = {
    idle: t.actionIdle,
    wander: t.actionWander,
    drink: t.actionDrink,
    forage: t.actionForage,
    sleep: t.actionSleep,
    shelter: t.actionShelter,
  };
  return map[action] ?? action;
}

export function causeLabel(lang: Lang, cause: string | null): string {
  const t = dict(lang);
  if (!cause) return '';
  const map: Record<string, string> = {
    dehydration: t.causeDehydration,
    starvation: t.causeStarvation,
    hypothermia: t.causeHypothermia,
    hyperthermia: t.causeHyperthermia,
    injury: t.causeInjury,
    age: t.causeAge,
  };
  return map[cause] ?? cause;
}

function Bar({ label, value, tone }: { label: string; value: number; tone: 'good' | 'warn' | 'bad' }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`need-row tone-${tone}`}>
      <span className="need-label">{label}</span>
      <span className="need-track" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <span className="need-fill" style={{ width: `${pct}%` }} />
      </span>
      <span className="need-value">{pct}%</span>
    </div>
  );
}

function tone(value: number): 'good' | 'warn' | 'bad' {
  return value < 0.25 ? 'bad' : value < 0.55 ? 'warn' : 'good';
}

export function BodySheet({
  lang, body, following, onFollow, onClose,
}: {
  lang: Lang;
  body: BodyView;
  following: boolean;
  onFollow: () => void;
  onClose: () => void;
}) {
  const t = dict(lang);
  const life = body.ageYears < 14 ? t.lifeChild : body.ageYears > 55 ? t.lifeElder : t.lifeAdult;
  return (
    <aside className="body-sheet" aria-label={`${t.body} ${body.id}`}>
      <div className="sheet-head">
        <div>
          <div className="eyebrow">{body.alive ? t.aliveNow : t.deadNow}</div>
          <div className="sheet-title">
            {body.sex === 'female' ? t.female : t.male} · {life}
          </div>
          <div className="sheet-id mono">#{body.id}</div>
        </div>
        <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close}>
          <CloseIcon />
        </button>
      </div>

      <div className="sheet-actions">
        <button className={`wide-btn ${following ? 'active' : ''}`} onClick={onFollow}>
          <TargetIcon />
          <span>{following ? t.releaseFollow : t.follow}</span>
        </button>
      </div>

      <div className="stat-grid two mono">
        <div className="stat"><div className="stat-label">{t.age}</div><div className="stat-value">{Math.floor(body.ageYears)} {t.years}</div></div>
        <div className="stat"><div className="stat-label">{t.height}</div><div className="stat-value">{body.heightM.toFixed(2)} m</div></div>
        <div className="stat"><div className="stat-label">{t.mass}</div><div className="stat-value">{body.massKg.toFixed(0)} kg</div></div>
        <div className="stat"><div className="stat-label">{t.action}</div><div className="stat-value">{actionLabel(lang, body.action)}</div></div>
        <div className="stat"><div className="stat-label">{t.coreTemp}</div><div className="stat-value">{body.coreC.toFixed(1)} °C</div></div>
        <div className="stat"><div className="stat-label">{t.livedFor}</div><div className="stat-value">{Math.floor(body.livedMinutes / 1440)} d</div></div>
        {body.pregnancyDays != null ? (
          <div className="stat"><div className="stat-label">{t.pregnancy}</div><div className="stat-value">{Math.round(body.pregnancyDays)} / {body.gestationDays} {t.days}</div></div>
        ) : null}
        {body.motherId ? (
          <div className="stat"><div className="stat-label">{t.nursedBy}</div><div className="stat-value mono">#{body.motherId}</div></div>
        ) : null}
      </div>

      {body.pregnancyDays != null && body.gestationDays > 0 ? (
        <Bar label={t.pregnancy} value={body.pregnancyDays / body.gestationDays} tone="good" />
      ) : null}

      <div className="section-title">{t.needs}</div>
      <Bar label={t.energy} value={body.energy} tone={tone(body.energy)} />
      <Bar label={t.reserve} value={body.reserve} tone="good" />
      <Bar label={t.bodyWater} value={body.water} tone={tone(body.water)} />
      <Bar label={t.warmth} value={body.warmth} tone={tone(body.warmth)} />
      <Bar label={t.health} value={body.health} tone={tone(body.health)} />
      <Bar label={t.fatigue} value={1 - body.fatigue} tone="good" />
      {body.injury > 0.02 ? <Bar label={t.injury} value={1 - body.injury} tone={tone(1 - body.injury)} /> : null}

      {!body.alive && body.cause ? (
        <p className="sheet-cause">{t.deadNow}: {causeLabel(lang, body.cause)}</p>
      ) : null}
      <p className="sheet-hint">{t.bodySheetHint}</p>
    </aside>
  );
}
