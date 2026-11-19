import { memoryId, type MemoryRecord } from '@ais/memory';
import { nameText } from '@ais/world';

/**
 * What the people of the world keep of the two things that happen *to* them
 * rather than being done by them: a death they were near, and a conversation
 * they had.
 *
 * It lives here, and not inside the 1 700-line server, because a memory is a
 * **record**, and a record must be verifiable without a running world: given the
 * bodies and the cause, one pure function says exactly which rows are written,
 * with what weight, with what place — and with what **facts**. The sentence is
 * not written here any more: `text` remains because it is what the search index
 * is made of, but the record now carries `{ name, cause, sex }` / `{ name, said }`
 * so the reader composes the words in their own language (the interface, session
 * 75). A memory that is prose in one language is a memory only some of the world
 * can read.
 *
 * Nothing here puts meaning on what happened: a cause is the body layer's own
 * word, a name is the world's, and the words of an exchange are the ones that
 * were said.
 */

/** The bond, as the writer reads it: two quantities, no meaning. */
export interface MemoryBond {
  contacts?: number;
  affection?: number;
}

/**
 * A body, as the writer reads it. It is the part of `Body` a memory is made of,
 * named narrowly so that a test can hold one without building a whole life.
 */
export interface MemoryBody {
  id: string;
  name: Parameters<typeof nameText>[0];
  sex: 'female' | 'male';
  x: number;
  y: number;
  cause?: string | null;
  bonds: Record<string, MemoryBond>;
  aware: readonly { id: string }[];
}

/**
 * Everybody who knew the one who died, or saw it happen, keeps the death — in
 * their own store, with the minute and the place of it.
 *
 * It is not a display: a body's memories are the material its mind reaches for,
 * and the only way a death outlives the instant it happened. A stranger seen to
 * fall is a shock; a person one had shared days with is a grief, and the weight
 * says which.
 */
export function deathMemories(
  worldId: string,
  at: number,
  bodies: readonly MemoryBody[],
  deadId: string,
  cause: string,
): MemoryRecord[] {
  const dead = bodies.find((body) => body.id === deadId);
  if (!dead) return [];
  const name = dead.name ? nameText(dead.name) : 'someone';
  const where = { x: Math.round(dead.x), y: Math.round(dead.y) };
  const records: MemoryRecord[] = [];
  for (const body of bodies) {
    if (body.id === deadId || body.cause) continue;
    const bond = body.bonds[deadId];
    const saw = body.aware.some((p) => p.id === deadId);
    if (!bond && !saw) continue;
    const closeness = bond
      ? Math.min(1, 0.4 + (bond.contacts ?? 0) / 40 + (bond.affection ?? 0) * 0.4)
      : 0.25;
    const salience = Math.max(0.25, Math.min(1, saw ? closeness : closeness * 0.7));
    const base = {
      worldId,
      bodyId: body.id,
      at,
      kind: 'death',
      about: deadId,
      place: where,
      // The facts first: who died, of what the body layer says, and whether the
      // language of the reader makes its participle agree. A person the world
      // has not named yet has no `name` in the bag — the reader has its own word
      // for "someone", and writing the engine's English one here would be the
      // same defect in a new place.
      facts: { ...(dead.name ? { name } : {}), cause, sex: dead.sex },
      text: `${name} died of ${cause}`,
      salience,
      provenance: 'death',
    };
    records.push({ id: memoryId(base), ...base });
  }
  return records;
}

/**
 * What the two of them keep of an exchange, each in the first person.
 *
 * Both sides remember it: the same words seen from either end, with the name of
 * the other one and the minute and the place. Only a conversation that produced
 * something is written down — the silence of two people with nothing to say is a
 * fact of the body layer and needs no record. The words are kept as they were
 * heard and are never translated: an exchange belongs to the language the world
 * speaks, not to the language of whoever reads the sheet.
 */
export function talkMemories(
  worldId: string,
  at: number,
  where: { x: number; y: number },
  a: MemoryBody,
  b: MemoryBody,
  said: string,
  first: boolean,
  provenance: string,
): MemoryRecord[] {
  const words = said.trim();
  if (!words) return [];
  const name = (body: MemoryBody): string => (body.name ? nameText(body.name) : 'someone');
  const place = { x: Math.round(where.x), y: Math.round(where.y) };
  return [
    { mine: a, other: b },
    { mine: b, other: a },
  ].map(({ mine, other }) => {
    const base = {
      worldId,
      bodyId: mine.id,
      at,
      kind: 'talk',
      about: other.id,
      place,
      facts: { ...(other.name ? { name: name(other) } : {}), said: words },
      text: `I spoke with ${name(other)}: ${words}`,
      // A first exchange is how a stranger stops being one; the same words said
      // again between people who know each other are ordinary company.
      salience: first ? 0.5 : 0.3,
      provenance,
    };
    return { id: memoryId(base), ...base };
  });
}
