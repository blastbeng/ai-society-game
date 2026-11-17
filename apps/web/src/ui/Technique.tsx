import type { ConceptView, TechniqueView } from '@ais/world';
import { dict, type Lang } from '../i18n';
import { describeConcept } from './technique';
import { PlaceLink } from './links';

/**
 * One record of the world's open ontology, drawn from its own structure.
 *
 * The interface is generic on purpose: it renders whatever the world has worked
 * out — a condition over the core facts, an effect on one outcome, a price, the
 * trials that decided it and who proposed it — and it invents no name for a
 * thing. A record with no label is shown as *not named yet*, because that is the
 * truth until the world has a word for it.
 *
 * What it never shows is an engine key. A body has an id (`#98x735-13`) and the
 * record knows it, but a reader of the Codex is being told a story about people
 * and places: the card says the name the world gave, *someone unnamed* when it
 * gave none, and a place to go to. The ids stay in the engine, where the map
 * asks for them, and are reachable on hover for whoever needs them.
 */
export function TechniqueCard({
  lang, view, holders, origin, names, onPick, onLocate,
}: {
  lang: Lang;
  view: TechniqueView | ConceptView;
  /** How many bodies hold it, when the card is drawn from the world's Codex. */
  holders?: number;
  origin?: ConceptView['origin'];
  /** The names the world gave, so the card says a person and not a key. */
  names?: (id: string) => string | null;
  /** Where a name is pressed: the sheet of that body. */
  onPick?: (id: string) => void;
  /** Where a place is pressed: the map, centred on it. */
  onLocate?: (place: { x: number; y: number }) => void;
}) {
  const t = dict(lang);
  const story = describeConcept(lang, view, { holders, origin, names });
  return (
    <li className={`technique state-${view.state}`}>
      <div className="technique-head">
        <span className="technique-name">{story.title}</span>
        {story.kind ? <span className="technique-kind">{story.kind}</span> : null}
        <span className={`technique-state state-${view.state}`}>{story.state}</span>
      </div>
      {/* What it does, in one sentence: when it applies, what it changes and
          what it costs. A reader should not have to assemble the meaning of a
          record out of four labelled fragments. */}
      <p className="technique-summary">{story.summary}</p>
      <div className="technique-note">{story.trial}</div>
      {story.learned ? (
        <div className="technique-note">
          <PersonLine text={story.learned.text} person={story.learned.person} onPick={onPick} />
        </div>
      ) : null}
      {story.named ? (
        <div className="technique-note">
          <PersonLine text={story.named.text} person={story.named.person} onPick={onPick} />
        </div>
      ) : null}
      {story.origin ? (
        <div className="technique-note technique-origin">
          <PersonLine text={story.origin.text} person={story.origin.person} onPick={onPick} />
          {story.place && onLocate ? <PlaceLink lang={lang} place={story.place} onLocate={onLocate} /> : null}
        </div>
      ) : null}
      {story.words.length > 1 ? (
        // Two words for one idea are two groups that named it separately: the
        // Codex shows both instead of choosing one.
        <div className="technique-note">
          {t.lexicon}: {story.words.join(' · ')}
        </div>
      ) : null}
    </li>
  );
}

/**
 * A sentence about one body, with that body made reachable.
 *
 * The text already says the name the world gave; what is added here is the one
 * thing a name cannot do on its own — take the reader to the person. The engine
 * key is not on the button at all, not even in the tooltip: a key that appears
 * when the pointer rests on a name is still a key the reader has to decode.
 */
function PersonLine({
  text, person, onPick,
}: {
  text: string;
  person: { id: string; name: string | null } | null;
  onPick?: (id: string) => void;
}) {
  if (!person || !onPick || !person.name) return <span>{text}</span>;
  const at = text.indexOf(person.name);
  if (at < 0) {
    return (
      <button className="person-link" onClick={() => onPick(person.id)}>
        {text}
      </button>
    );
  }
  return (
    <>
      {at > 0 ? <span>{text.slice(0, at)}</span> : null}
      <button className="person-link" onClick={() => onPick(person.id)}>
        {person.name}
      </button>
      <span>{text.slice(at + person.name.length)}</span>
    </>
  );
}
