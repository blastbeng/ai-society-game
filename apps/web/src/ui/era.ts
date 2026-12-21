import { dict, type Lang } from '../i18n';
import type { EraRecordView } from '../types';

/**
 * The label of one era, composed from the world's own counts and nothing else.
 *
 * There is no authored name for an age anywhere: the label says which era it is,
 * the generation it opened at, and what the world itself recorded inside it —
 * lives begun and ended, ideas first seen, lost and rediscovered, grounds
 * taken, groups come apart. The words around the numbers come from the
 * interface's own dictionary, so the same era reads in English and in Italian.
 */
export function eraLabel(era: EraRecordView, lang: Lang): string {
  const t = dict(lang);
  const l = era.label;
  return [
    `${t.eraLabelPrefix} ${era.index}`,
    `${t.eraLabelGeneration} ${l.generation}`,
    `${t.eraLabelBirths} ${l.births}`,
    `${t.eraLabelDeaths} ${l.deaths}`,
    `${t.eraLabelIdeas} ${l.ideas}`,
    `${t.eraLabelLost} ${l.ideasLost}`,
    `${t.eraLabelBack} ${l.ideasRediscovered}`,
    `${t.eraLabelPlaces} ${l.placesFounded}`,
    `${t.eraLabelPeoples} ${l.peoplesFounded}`,
  ].join(' · ');
}
