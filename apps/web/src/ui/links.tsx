import type { ReactNode } from 'react';
import { PinIcon } from './Icons';
import { dict, type Lang } from '../i18n';
import type { PersonRef } from './chronicle';

/**
 * The two doors a record has onto the world: the people in it, and the place.
 *
 * Every panel that shows a record — the chronicle, the Codex, and whatever comes
 * next — says *who* and *where* the same way, so that a reader learns one
 * gesture instead of four. A name is a thing to press; a place is a thing to go
 * to. Nothing here invents content: the names are the world's, and the place is
 * the record's own coordinates.
 */

/**
 * A sentence with its people made reachable.
 *
 * The chronicle says the name the world gave, and a name in a chronicle is not
 * decoration: a reader who reads *Aru died* wants to see Aru. Every occurrence
 * of a name the record cast becomes something to press — the longest name first,
 * so a person called in two words is found before the one word inside it — and
 * the rest of the sentence is left exactly as the world wrote it.
 */
export function LinkedText({
  text, cast, onPick,
}: {
  text: string;
  cast: PersonRef[];
  onPick: (id: string) => void;
}) {
  const people = cast
    .filter((p): p is PersonRef & { name: string } => !!p.name)
    .sort((a, b) => b.name.length - a.name.length);
  if (people.length === 0 || !text) return <>{text}</>;
  const parts: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length > 0) {
    let hit: { at: number; person: PersonRef & { name: string } } | null = null;
    for (const person of people) {
      const at = rest.indexOf(person.name);
      if (at < 0) continue;
      if (!hit || at < hit.at || (at === hit.at && person.name.length > hit.person.name.length)) {
        hit = { at, person };
      }
    }
    if (!hit) {
      parts.push(rest);
      break;
    }
    const found = hit;
    if (found.at > 0) parts.push(rest.slice(0, found.at));
    parts.push(
      <button
        key={`p${key++}`}
        className="person-link"
        title={found.person.name}
        onClick={() => onPick(found.person.id)}
      >
        {found.person.name}
      </button>,
    );
    rest = rest.slice(found.at + found.person.name.length);
  }
  return <>{parts}</>;
}

/**
 * Where it happened, as a door onto the map.
 *
 * The coordinates are on the face of the button because this world has no place
 * names yet — the day it invents one, that name will be here instead, and the
 * button will still do the same thing. A place per record, never a direction.
 */
export function PlaceLink({
  lang, place, onLocate,
}: {
  lang: Lang;
  place: { x: number; y: number };
  onLocate: (place: { x: number; y: number }) => void;
}) {
  const t = dict(lang);
  const where = `${Math.round(place.x)}, ${Math.round(place.y)}`;
  return (
    <button
      className="place-link"
      onClick={() => onLocate(place)}
      title={`${t.showOnMap} · ${where}`}
    >
      <PinIcon width={14} height={14} />
      <span>{t.showOnMap}</span>
      <span className="place-coords mono">{where}</span>
    </button>
  );
}
