import type { BodyView, GiftView } from '../types';
import { dict, type Lang } from '../i18n';
import { CloseIcon, TargetIcon } from './Icons';
import { TechniqueCard } from './Technique';
import { Conversation } from './Conversation';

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
    nurse: t.actionNurse,
  };
  return map[action] ?? action;
}

/** How a body was doing, in the words the sheet uses for it. */
export function postureLabel(lang: Lang, posture: string): string {
  const t = dict(lang);
  const map: Record<string, string> = {
    standing: t.postureStanding,
    walking: t.postureWalking,
    lying: t.postureLying,
    dead: t.postureDead,
  };
  return map[posture] ?? posture;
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

/** A bond quantity as a percentage: it is a fraction of the most it can be. */
function pct(value: number): string {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

export function BodySheet({
  lang, body, following, onFollow, onClose, onAnswer, onGift, withTalk = true,
}: {
  lang: Lang;
  body: BodyView;
  following: boolean;
  onFollow: () => void;
  onClose: () => void;
  /** A line the body answered: the map draws it over its head. */
  onAnswer: (bodyId: string, answer: string) => void;
  /** Matter changed the body's stores: the numbers on this sheet are stale. */
  onGift: (gift: GiftView) => void;
  /**
   * Whether this sheet carries the conversation. Two sheets can describe the
   * same body at once — the one inside the Inhabitants drawer and the one on the
   * map — and a body has one mouth: only the sheet on the map, where the body is,
   * carries the input, so a line is never typed into a copy.
   */
  withTalk?: boolean;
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

      {/* The one place where the player acts: words and matter, on this body. */}
      {withTalk ? <Conversation lang={lang} body={body} onAnswer={onAnswer} onGift={onGift} /> : null}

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

      <div className="section-title">{t.will}</div>
      {body.intent ? (
        <p className="sheet-will">
          <span className="will-action">{actionLabel(lang, body.intent.action)}</span>
          {body.intent.because ? <span className="will-because"> — {t.willBecause} {body.intent.because}</span> : null}
        </p>
      ) : (
        <p className="sheet-empty">{t.willNone}</p>
      )}

      <div className="section-title">{t.feels}</div>
      <Bar label={t.distress} value={1 - body.distress} tone={tone(1 - body.distress)} />
      <Bar label={t.fearAffect} value={1 - body.fear} tone={tone(1 - body.fear)} />

      <div className="section-title">
        {t.knows}
        {body.knows > 0 ? <span className="section-count">{body.knows} {t.knowsCount}</span> : null}
      </div>
      {body.bonds.length === 0 ? (
        <p className="sheet-empty">{t.knowsNone}</p>
      ) : (
        <ul className="bond-list">
          {body.bonds.map((bond) => (
            <li key={bond.id} className={`bond-row${bond.dead ? ' bond-dead' : ''}`}>
              <span className="mono bond-id">#{bond.id}</span>
              <span className="bond-chips">
                <span className="bond-chip tone-trust">{t.bondTrust} {pct(bond.trust)}</span>
                <span className="bond-chip tone-affection">{t.bondAffection} {pct(bond.affection)}</span>
                {bond.fear > 0.02 ? <span className="bond-chip tone-fear">{t.bondFear} {pct(bond.fear)}</span> : null}
                {bond.resentment > 0.02 ? <span className="bond-chip tone-grudge">{t.bondResentment} {pct(bond.resentment)}</span> : null}
              </span>
              <span className="mono bond-note">
                {bond.dead ? t.bondDead : bond.debtKcal >= 1 ? `${Math.round(bond.debtKcal)} ${t.bondDebt}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="sheet-hint">{t.bondHint}</p>

      <div className="section-title">
        {t.invented}
        {body.techniqueCount > 0 ? <span className="section-count">{body.techniqueCount}</span> : null}
      </div>
      {body.techniques.length === 0 ? (
        <p className="sheet-empty">{t.inventedNone}</p>
      ) : (
        <ul className="technique-list">
          {body.techniques.map((record) => (
            <TechniqueCard key={record.id} lang={lang} view={record} />
          ))}
        </ul>
      )}
      <p className="sheet-hint">{t.inventedHint}</p>

      <div className="section-title">{t.perceives}</div>
      {body.aware.length === 0 ? (
        <p className="sheet-empty">{t.perceivesNone}</p>
      ) : (
        <ul className="aware-list">
          {body.aware.map((seen) => (
            <li key={seen.id} className="aware-row">
              <span className="mono">#{seen.id}</span>
              <span className={`aware-posture posture-${seen.posture}`}>
                {seen.cry > 0.15 ? `${t.crying}` : postureLabel(lang, seen.posture)}
              </span>
              <span className="aware-note">
                {seen.kin === 'child' ? t.kinChild : seen.kin === 'mother' ? t.kinMother : ''}
                {seen.heard ? ` · ${t.heardNotSeen}` : ''}
              </span>
              <span className="mono aware-distance">{seen.distance.toFixed(0)} {t.tiles}</span>
            </li>
          ))}
        </ul>
      )}

      {!body.alive && body.cause ? (
        <p className="sheet-cause">{t.deadNow}: {causeLabel(lang, body.cause)}</p>
      ) : null}
      <p className="sheet-hint">{t.bodySheetHint}</p>
    </aside>
  );
}
