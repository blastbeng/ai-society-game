import {
  holdersOfPeople, holdsPractice, openPeoples, peopleOfCamp, peopleWord, placeWord, ruleSignature, wordIndex,
  type Body, type People, type Settlement, type Structure,
} from '@ais/world';

/**
 * The peoples and what they hold — a reader over the world's own state (S7,
 * issue #13, the "distinguishable by lexicon and by what they do" clause).
 *
 * This module writes nothing and owns nothing: it is a view of the records the
 * world already keeps. A `People` is the world's own group of living bodies
 * (`packages/world/src/people.ts`); what each group *has* is already on the
 * bodies and on the ground — the words its living holders say (`Lexeme`), the
 * ideas they hold (`Technique`), the places they go for a failing need
 * (`Practice`), the grounds they hold (`Settlement`) and the things they
 * raised (`Structure`). There is no `Culture` record, no name the engine chose
 * and no threshold: the document counts what the state holds and compares it
 * pair by pair, so two seeds can be read side by side.
 *
 * **What "differs" means here**, so the number cannot be gamed:
 *
 * - **lexicon**: the words the people's living holders actually say, one
 *   winning word per signature (`wordHeldBy`'s own rule: most holders, then
 *   oldest, then lexicographic). Two peoples' lexicons differ when they say a
 *   different word for the same signature, or when a signature is named by one
 *   and not the other.
 * - **what they do**: the rule signatures their living holders hold, the
 *   practices they keep (`holdsPractice`), and the invented kinds of the
 *   structures their builders raised. Two peoples' doing differs when those
 *   sets differ.
 * - **distinguishable**: an open people that differs from *every* other open
 *   people in **both** coordinates. A people with nobody to differ from is not
 *   distinguishable. No count is capped and no label is authored.
 */

export const PEOPLES_FORMAT = 'ais-peoples/1';

/** One word a people says, for one signature (an idea, a place, a group). */
export interface PeopleWordView {
  signature: string;
  word: string;
  kind: string;
  /** Living holders of the people that say this word. */
  holders: number;
}

export interface PeoplePracticeView {
  need: string;
  action: string;
  holders: number;
}

export interface PeoplePlaceView {
  id: string;
  x: number;
  y: number;
  since: number;
  /** The word the world gave the place, '' while nobody named it. */
  word: string;
}

export interface PeopleMakingView {
  /** The invented concept the raising rule belonged to; '' if never named. */
  kindId: string;
  count: number;
}

/** What one open people holds right now, read off the living holders. */
export interface PeopleProfile {
  id: string;
  since: number;
  /** The word the people is called by in its holders' lexicons, '' while unnamed. */
  called: string;
  holders: number;
  /** One winning word per signature the people has a live word for, sorted by signature. */
  words: PeopleWordView[];
  /** Distinct words spoken across its living holders (case folded). */
  distinctWords: number;
  /** Distinct rule signatures its living holders hold, sorted. */
  ideas: string[];
  practices: PeoplePracticeView[];
  places: PeoplePlaceView[];
  making: PeopleMakingView[];
}

/** How two peoples compare, field by field. */
export interface PeoplePairView {
  a: string;
  b: string;
  wordsA: number;
  wordsB: number;
  /** Signatures both peoples name. */
  sharedSignatures: number;
  namedAlike: number;
  namedDifferently: number;
  wordsOnlyA: number;
  wordsOnlyB: number;
  lexiconDiffers: boolean;
  ideasShared: number;
  ideasOnlyA: number;
  ideasOnlyB: number;
  practicesShared: number;
  practicesOnlyA: number;
  practicesOnlyB: number;
  makingOnlyA: number;
  makingOnlyB: number;
  doingDiffers: boolean;
  /** Both coordinates differ: the two peoples are distinguishable. */
  differs: boolean;
}

export interface PeoplesDocument {
  format: 'ais-peoples/1';
  provenance: {
    world: string;
    seed: number;
    source: 'state';
    tick: number;
  };
  openPeoples: number;
  peoples: PeopleProfile[];
  pairs: PeoplePairView[];
  /** Open peoples that differ from every other open people in both coordinates. */
  distinguishable: number;
}

export interface PeoplesMeta {
  world: string;
  seed: number;
  tick: number;
}

export interface PeoplesInput {
  bodies: readonly Body[];
  peoples: readonly People[];
  settlements: readonly Settlement[];
  structures: readonly Structure[];
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

interface WordEntry {
  word: string;
  kind: string;
  hosts: Set<number>;
  since: number;
}

/**
 * One winning word per signature across a group of holders: the rule of
 * `wordHeldBy` (most holders, then the oldest word, then the lexicographically
 * smaller one), read once over the holders' own indexes instead of once per
 * signature.
 */
function wordsOfHolders(holders: readonly Body[]): Map<string, { word: string; kind: string; holders: number }> {
  const bySignature = new Map<string, Map<string, WordEntry>>();
  holders.forEach((holder, index) => {
    for (const [signature, lexeme] of wordIndex(holder)) {
      const word = String(lexeme.word).trim();
      if (!word) continue;
      const key = word.toLowerCase();
      let groups = bySignature.get(signature);
      if (!groups) {
        groups = new Map();
        bySignature.set(signature, groups);
      }
      let entry = groups.get(key);
      if (!entry) {
        entry = { word, kind: lexeme.kind ?? '', hosts: new Set<number>(), since: lexeme.since };
        groups.set(key, entry);
      }
      entry.hosts.add(index);
      if (lexeme.since < entry.since) entry.since = lexeme.since;
    }
  });
  const out = new Map<string, { word: string; kind: string; holders: number }>();
  for (const signature of [...bySignature.keys()].sort(byText)) {
    let best: { word: string; kind: string; holders: number; since: number } | null = null;
    for (const entry of bySignature.get(signature)!.values()) {
      const candidate = { word: entry.word, kind: entry.kind, holders: entry.hosts.size, since: entry.since };
      if (!best
        || candidate.holders > best.holders
        || (candidate.holders === best.holders && candidate.since < best.since)
        || (candidate.holders === best.holders && candidate.since === best.since && candidate.word < best.word)) {
        best = candidate;
      }
    }
    if (best) out.set(signature, { word: best.word, kind: best.kind, holders: best.holders });
  }
  return out;
}

/**
 * Read the peoples and what they hold out of the state, and compare them pair
 * by pair. Pure: the same state always folds to the same document, byte for
 * byte, in any process and on any machine (no locale, no wall clock).
 */
export function buildPeoplesDocument(input: PeoplesInput, meta: PeoplesMeta): PeoplesDocument {
  const { bodies, peoples, settlements, structures } = input;

  // The open peoples somebody living stands in, in the order they were founded.
  const open = openPeoples(peoples)
    .map((people) => ({ people, holders: holdersOfPeople(people, bodies) }))
    .filter(({ holders }) => holders.length > 0);

  // What was raised, by the people of the builder whose record the state keeps.
  const bodyById = new Map<string, Body>();
  for (const body of bodies) bodyById.set(body.id, body);
  const makingByPeople = new Map<string, Map<string, number>>();
  for (const structure of structures) {
    const owner = bodyById.get(structure.builderId)?.peopleId;
    if (!owner) continue;
    let kinds = makingByPeople.get(owner);
    if (!kinds) {
      kinds = new Map();
      makingByPeople.set(owner, kinds);
    }
    const kindId = structure.kindId ?? '';
    kinds.set(kindId, (kinds.get(kindId) ?? 0) + 1);
  }

  const profiles: PeopleProfile[] = open.map(({ people, holders }) => {
    const wordMap = wordsOfHolders(holders);
    const words: PeopleWordView[] = [...wordMap.entries()].map(([signature, entry]) => ({
      signature, word: entry.word, kind: entry.kind, holders: entry.holders,
    }));

    // Distinct words spoken across the holders: the size of the vocabulary the
    // people actually says, whatever signatures the words name.
    const distinct = new Set<string>();
    for (const holder of holders) {
      for (const lexeme of wordIndex(holder).values()) {
        const word = String(lexeme.word).trim().toLowerCase();
        if (word) distinct.add(word);
      }
    }

    const ideaSet = new Set<string>();
    for (const holder of holders) {
      for (const technique of holder.techniques) ideaSet.add(ruleSignature(technique.rule));
    }
    const ideas = [...ideaSet].sort(byText);

    const practiceHosts = new Map<string, { need: string; action: string; hosts: Set<number> }>();
    holders.forEach((holder, index) => {
      for (const practice of holder.practices) {
        if (!holdsPractice(practice)) continue;
        const key = `${practice.need}|${practice.action}`;
        let entry = practiceHosts.get(key);
        if (!entry) {
          entry = { need: practice.need, action: practice.action, hosts: new Set<number>() };
          practiceHosts.set(key, entry);
        }
        entry.hosts.add(index);
      }
    });
    const practices: PeoplePracticeView[] = [...practiceHosts.values()]
      .sort((x, y) => byText(x.need, y.need) || byText(x.action, y.action))
      .map((entry) => ({ need: entry.need, action: entry.action, holders: entry.hosts.size }));

    const places: PeoplePlaceView[] = [];
    for (const settlement of settlements) {
      if (settlement.until !== null) continue;
      const holder = peopleOfCamp(peoples, bodies, settlement.campId);
      if (!holder || holder.id !== people.id) continue;
      places.push({
        id: settlement.id,
        x: settlement.x,
        y: settlement.y,
        since: settlement.since,
        word: placeWord(holders, settlement.campId)?.word ?? '',
      });
    }
    places.sort((x, y) => x.since - y.since || byText(x.id, y.id));

    const kinds = makingByPeople.get(people.id);
    const making: PeopleMakingView[] = kinds
      ? [...kinds.entries()].sort((x, y) => byText(x[0], y[0])).map(([kindId, count]) => ({ kindId, count }))
      : [];

    return {
      id: people.id,
      since: people.since,
      called: peopleWord(holders, people.id)?.word ?? '',
      holders: holders.length,
      words,
      distinctWords: distinct.size,
      ideas,
      practices,
      places,
      making,
    };
  });

  const pairs: PeoplePairView[] = [];
  const differsWith: Array<Set<number>> = profiles.map(() => new Set<number>());
  const practiceKey = (p: PeoplePracticeView): string => `${p.need}|${p.action}`;
  const makingKinds = (p: PeopleProfile): Set<string> => new Set(p.making.filter((m) => m.count > 0).map((m) => m.kindId));

  for (let i = 0; i < profiles.length; i++) {
    for (let j = i + 1; j < profiles.length; j++) {
      const A = profiles[i]!;
      const B = profiles[j]!;

      const aWords = new Map(A.words.map((w) => [w.signature, w.word.toLowerCase().trim()]));
      const bWords = new Map(B.words.map((w) => [w.signature, w.word.toLowerCase().trim()]));
      let namedAlike = 0;
      let namedDifferently = 0;
      let wordsOnlyA = 0;
      let wordsOnlyB = 0;
      for (const [signature, word] of aWords) {
        const other = bWords.get(signature);
        if (other === undefined) wordsOnlyA += 1;
        else if (other === word) namedAlike += 1;
        else namedDifferently += 1;
      }
      for (const signature of bWords.keys()) {
        if (!aWords.has(signature)) wordsOnlyB += 1;
      }
      const lexiconDiffers = namedDifferently > 0 || wordsOnlyA + wordsOnlyB > 0;

      const aIdeas = new Set(A.ideas);
      const bIdeas = new Set(B.ideas);
      let ideasShared = 0;
      let ideasOnlyA = 0;
      let ideasOnlyB = 0;
      for (const signature of aIdeas) {
        if (bIdeas.has(signature)) ideasShared += 1;
        else ideasOnlyA += 1;
      }
      for (const signature of bIdeas) {
        if (!aIdeas.has(signature)) ideasOnlyB += 1;
      }

      const aPractices = new Set(A.practices.map(practiceKey));
      const bPractices = new Set(B.practices.map(practiceKey));
      let practicesShared = 0;
      let practicesOnlyA = 0;
      let practicesOnlyB = 0;
      for (const key of aPractices) {
        if (bPractices.has(key)) practicesShared += 1;
        else practicesOnlyA += 1;
      }
      for (const key of bPractices) {
        if (!aPractices.has(key)) practicesOnlyB += 1;
      }

      const aMaking = makingKinds(A);
      const bMaking = makingKinds(B);
      let makingOnlyA = 0;
      let makingOnlyB = 0;
      for (const kindId of aMaking) {
        if (!bMaking.has(kindId)) makingOnlyA += 1;
      }
      for (const kindId of bMaking) {
        if (!aMaking.has(kindId)) makingOnlyB += 1;
      }

      const doingDiffers = ideasOnlyA + ideasOnlyB + practicesOnlyA + practicesOnlyB + makingOnlyA + makingOnlyB > 0;
      const differs = lexiconDiffers && doingDiffers;
      pairs.push({
        a: A.id,
        b: B.id,
        wordsA: A.words.length,
        wordsB: B.words.length,
        sharedSignatures: namedAlike + namedDifferently,
        namedAlike,
        namedDifferently,
        wordsOnlyA,
        wordsOnlyB,
        lexiconDiffers,
        ideasShared,
        ideasOnlyA,
        ideasOnlyB,
        practicesShared,
        practicesOnlyA,
        practicesOnlyB,
        makingOnlyA,
        makingOnlyB,
        doingDiffers,
        differs,
      });
      if (differs) {
        differsWith[i]!.add(j);
        differsWith[j]!.add(i);
      }
    }
  }

  let distinguishable = 0;
  if (profiles.length >= 2) {
    for (let i = 0; i < profiles.length; i++) {
      if (differsWith[i]!.size === profiles.length - 1) distinguishable += 1;
    }
  }

  return {
    format: PEOPLES_FORMAT,
    provenance: { world: meta.world, seed: meta.seed, source: 'state', tick: meta.tick },
    openPeoples: profiles.length,
    peoples: profiles,
    pairs,
    distinguishable,
  };
}
