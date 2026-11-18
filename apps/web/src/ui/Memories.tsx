import { useEffect, useState } from 'react';
import { worldTime } from '@ais/world';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import type { MemoryHit } from '../types';

/**
 * What this body remembers, as its own store holds it.
 *
 * The chronicle is the world's history, told once and for everybody; this is one
 * body's share of it — smaller, partial, weighted by what the hour cost it. The
 * panel asks for the last things it lived, or for the ones its own words reach.
 *
 * Nothing here is a score and nothing is graded: a memory is a thing that
 * happened, and the list is how a player sees that a person has a past. Empty is
 * a state, not a gap — a body that has lived nothing worth keeping says so.
 */
export function Memories({ bodyId, lang }: { bodyId: string; lang: Lang }) {
  const t = dict(lang);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<MemoryHit[] | null>(null);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState(false);

  // Another body is another mind: the search does not follow the selection.
  useEffect(() => { setQuery(''); }, [bodyId]);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    // A search that is still being typed is not a request per keystroke: the
    // list trails the words by a fifth of a second.
    const wait = query.trim() ? 220 : 0;
    const id = setTimeout(() => {
      api.memories(bodyId, query.trim(), 40)
        .then((r) => {
          if (!alive) return;
          setHits(r.memories);
          setTotal(r.total);
        })
        .catch(() => {
          if (!alive) return;
          setFailed(true);
          setHits([]);
        });
    }, wait);
    return () => { alive = false; clearTimeout(id); };
  }, [bodyId, query]);

  const shown = hits ?? [];
  return (
    <>
      <div className="section-title">
        {t.remembers}
        {total > 0 ? <span className="section-count">{total} {t.remembersCount}</span> : null}
      </div>
      {total > 0 ? (
        <input
          className="memory-search"
          type="search"
          value={query}
          placeholder={t.remembersSearch}
          aria-label={t.remembersSearch}
          onChange={(e) => setQuery(e.target.value)}
        />
      ) : null}
      {hits == null ? null : shown.length === 0 ? (
        <p className="sheet-empty">{failed ? t.remembersNoMatch : query.trim() ? t.remembersNoMatch : t.remembersNone}</p>
      ) : (
        <ul className="memory-list">
          {shown.map((memory) => {
            const clock = worldTime(memory.at);
            return (
              <li key={memory.id} className="memory-row">
                <span className="memory-when mono">
                  {clock.year}-{String(clock.dayOfYear).padStart(3, '0')} {String(clock.hour).padStart(2, '0')}:
                  {String(clock.minute).padStart(2, '0')}
                </span>
                <span className={`memory-kind kind-${memory.kind}`}>{memory.kind}</span>
                <span className="memory-text">{memory.text}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="sheet-hint">{t.remembersHint}</p>
    </>
  );
}
