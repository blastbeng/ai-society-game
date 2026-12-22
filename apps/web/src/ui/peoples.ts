import { dict, type Lang } from '../i18n';
import type { PeopleProfileView, PeoplesView } from '../types';

/**
 * The words the World drawer puts around the groups of people (S7, issue
 * #13). Nothing here names a people: the name is the word the world's own
 * lexicons gave it (`profile.called`), and a group nobody named yet is said by
 * its position in the list (`Group 1`, `Gruppo 1`). The rest is the interface's
 * own dictionary over the counts `/api/world/peoples` read off the state — a
 * window on what the world holds, never a label the engine chose and never a
 * task for the player.
 */

/** What the world calls this group, or a position when nobody has named it. */
export function peopleName(profile: PeopleProfileView, index: number, lang: Lang): string {
  const t = dict(lang);
  if (profile.called) return profile.called;
  return `${t.peopleGroup} ${index + 1}`;
}

/** One line of what the group holds: the counts the reader folded, in this language. */
export function peopleHoldingsLine(profile: PeopleProfileView, lang: Lang): string {
  const t = dict(lang);
  const raised = profile.making.reduce((sum, m) => sum + m.count, 0);
  return [
    `${profile.holders} ${t.peopleHolders}`,
    `${t.peopleWords} ${profile.words.length}`,
    `${t.peopleIdeas} ${profile.ideas.length}`,
    `${t.peoplePractices} ${profile.practices.length}`,
    `${t.peoplePlaces} ${profile.places.length}`,
    `${t.peopleMaking} ${raised}`,
  ].join(' · ');
}

/** How many groups there are and how many of them are distinguishable from all the others. */
export function peoplesHeadline(view: PeoplesView, lang: Lang): string {
  const t = dict(lang);
  return [
    `${view.openPeoples} ${t.peoplesOpen}`,
    `${t.peoplesDistinguishable} ${view.distinguishable}`,
  ].join(' · ');
}
