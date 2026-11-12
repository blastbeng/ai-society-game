import type { ConceptView, TechniqueView } from '@ais/world';
import { dict, type Lang } from '../i18n';

/**
 * One record of the world's open ontology, drawn from its own structure.
 *
 * The interface is generic on purpose: it renders whatever the world has
 * worked out — a condition over the core facts, an effect on one outcome, a
 * price, the trials that decided it and who proposed it — and it invents no
 * name for a thing. A record with no label is shown as *not named yet*, because
 * that is the truth until the world has a word for it.
 */

/** Which label of the dictionary names each fact. Physical quantities only. */
const FACT_LABEL: Record<string, string> = {
  'body.water': 'bodyWater',
  'body.energy': 'energy',
  'body.fatigue': 'fatigue',
  'body.warmth': 'warmth',
  'body.coreC': 'coreTemp',
  'body.injury': 'injury',
  'body.health': 'health',
  'body.distress': 'distress',
  'body.fear': 'fearAffect',
  'air.temperature': 'temperature',
  'air.precipitation': 'precipitation',
  'air.windSpeed': 'wind',
  'air.daylight': 'daylight',
  'ground.food': 'food',
  'ground.shelter': 'shelter',
  'ground.water': 'water',
  'self.others': 'others',
};

/** Facts that are a fraction of something, drawn as a percentage. */
const PERCENT = new Set([
  'body.water', 'body.energy', 'body.fatigue', 'body.warmth', 'body.injury',
  'body.health', 'body.distress', 'body.fear', 'air.daylight', 'ground.food', 'ground.shelter',
]);

const UNIT: Record<string, string> = {
  'body.coreC': ' °C',
  'air.temperature': ' °C',
  'air.windSpeed': ' m/s',
  'air.precipitation': ' mm/h',
};

const STORE_UNIT: Record<string, string> = { energyKcal: ' kcal', fatKcal: ' kcal', waterL: ' L' };

const OP: Record<string, string> = { lt: '<', lte: '≤', gt: '>', gte: '≥' };

function factLabel(t: Record<string, string>, fact: string): string {
  const key = FACT_LABEL[fact];
  return (key ? t[key] : '') || fact;
}

function formatValue(fact: string, value: number): string {
  if (PERCENT.has(fact)) return `${Math.round(value * 100)}%`;
  const unit = UNIT[fact] ?? '';
  const rounded = Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded}${unit}`;
}

/** Where a record came from, in the words of the interface. */
function viaText(t: Record<string, string>, via: string): string {
  if (via === 'model') return t.viaModel;
  if (via === 'teaching') return t.viaTeaching;
  if (via === 'imitation') return t.viaImitation;
  return t.viaOutcome;
}

export function conditionText(lang: Lang, condition: TechniqueView['conditions'][number]): string {
  const t = dict(lang);
  return `${condition.negated ? '¬' : ''}${factLabel(t, condition.fact)} ${OP[condition.op] ?? condition.op} ${formatValue(condition.fact, condition.value)}`;
}

export function TechniqueCard({
  lang, view, holders, origin,
}: {
  lang: Lang;
  view: TechniqueView | ConceptView;
  /** How many bodies hold it, when the card is drawn from the world's Codex. */
  holders?: number;
  origin?: ConceptView['origin'];
}) {
  const t = dict(lang);
  const state = view.state === 'trial' ? t.stateTrial : view.state === 'adopted' ? t.stateAdopted : t.stateRejected;
  return (
    <li className={`technique state-${view.state}`}>
      <div className="technique-head">
        <span className="technique-name">{view.label || t.conceptUnnamed}</span>
        {view.kind ? <span className="technique-kind">{view.kind}</span> : null}
        <span className={`technique-state state-${view.state}`}>{state}</span>
      </div>
      <div className="technique-line">
        <span className="technique-key">{t.conceptWhen}</span>
        <span className="mono">{view.conditions.map((c) => conditionText(lang, c)).join(' · ')}</span>
      </div>
      <div className="technique-line">
        <span className="technique-key">{t.conceptThen}</span>
        <span className="mono">
          {view.effects
            .map((e) => (e.op === 'modifier' ? `×${e.factor} · ${e.minutes} min` : ''))
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {view.cost.length > 0 ? (
        <div className="technique-line">
          <span className="technique-key">{t.conceptCost}</span>
          <span className="mono">{view.cost.map((c) => `${c.amount}${STORE_UNIT[c.target] ?? ''}`).join(' · ')}</span>
        </div>
      ) : null}
      <div className="technique-note">
        {t.conceptTrials} {view.realisations} · {view.wins} {t.conceptWins} · {view.losses} {t.conceptLosses}
        {holders != null ? ` · ${holders} ${holders === 1 ? t.holdersOne : t.holdersMany}` : ''}
      </div>
      {view.transmission ? (
        <div className="technique-note">
          {view.transmission.mode === 'teaching' ? t.viaTeaching : t.viaImitation}{' '}
          #{view.transmission.from} · {t.fidelity} {Math.round(view.transmission.fidelity * 100)}%
        </div>
      ) : null}
      {view.namedBy ? (
        <div className="technique-note">
          {t.namedBy} #{view.namedBy.agent} · {viaText(t, view.namedBy.via)}
        </div>
      ) : null}
      {'words' in view && view.words.length > 1 ? (
        // Two words for one idea are two groups that named it separately: the
        // Codex shows both instead of choosing one.
        <div className="technique-note">
          {t.lexicon}: {view.words.map((w) => w.word).join(' · ')}
        </div>
      ) : null}
      {origin ? (
        <div className="technique-note">
          #{origin.agent} · {viaText(t, origin.via)}
        </div>
      ) : null}
    </li>
  );
}
