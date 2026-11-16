import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import type { BodyView, PublicWorld } from '../types';
import { extinctionOf, waysOut, type WayOut } from './extinct';

/**
 * Nobody is left.
 *
 * The world does not end when its last body dies — the weather, the water, the
 * ground and the chronicle go on, and the map is still the map — so this is not a
 * game-over screen and it says nothing about winning or losing. It is the one
 * place the world can be given people again, and it offers the two acts that do
 * it, once, in the terms each of them really has:
 *
 * - **a band arrives, here and now** — a physical act on the world that is
 *   already here. The seed, the ground, the water, the weather, the records and
 *   the chronicle are untouched; only people are new, at the spawn, on the day the
 *   world has reached. Any account with access may take it;
 * - **the world is reset to its first day** — a new world under the same name,
 *   with a new seed, an empty chronicle and the clock at zero. Exactly the act the
 *   Admin drawer performs, so it stays the owner's and the administrator's; a
 *   viewer is told whose it is instead of being offered a button that is refused.
 *
 * It is **persistent** by construction: there is no way to close it into nothing.
 * The window can be put aside ("look at the world as it is"), which leaves a strip
 * on the map that cannot be missed and brings the window back in one click — the
 * world stays dead until somebody chooses, and the choice is never forgotten.
 */
export function ExtinctPrompt({
  bodies, world, lang, day, year, canReset, onChanged,
}: {
  bodies: BodyView[];
  world: PublicWorld | null;
  lang: Lang;
  /** The day of the year and the year the world has reached. */
  day: number;
  year: number;
  canReset: boolean;
  onChanged: () => void;
}) {
  const t = dict(lang);
  const { extinct, dead } = extinctionOf(bodies);
  const ways = waysOut(extinct, canReset);
  const [aside, setAside] = useState(false);
  const [busy, setBusy] = useState<WayOut | null>(null);
  const [confirm, setConfirm] = useState<WayOut | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);

  // A world that has people again is not a world waiting for a choice: the
  // window goes as soon as somebody breathes, whatever the player did.
  useEffect(() => {
    if (!extinct) {
      setAside(false);
      setConfirm(null);
      setError(null);
    }
  }, [extinct]);

  useEffect(() => {
    if (!extinct) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAside(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [extinct]);

  const act = useCallback(async (which: WayOut) => {
    if (busy) return;
    // The reset throws a world away: it asks once, in place, and the second press
    // is the act. An arrival is additive and reversible by the world itself (the
    // band lives or does not), so it goes on the first press.
    if (which === 'reset' && confirm !== 'reset') {
      setConfirm('reset');
      return;
    }
    setBusy(which);
    setError(null);
    try {
      if (which === 'arrive') await api.repopulate();
      else await api.resetWorld();
      onChanged();
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setError(code === 'NOT_EXTINCT' ? t.extinctAlready : code === 'ADMIN_ONLY' ? t.extinctOwnerOnly : t.extinctFailed);
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }, [busy, confirm, onChanged, t]);

  if (!extinct) return null;

  if (aside) {
    return (
      <button className="extinct-strip" type="button" onClick={() => setAside(false)}>
        <span className="extinct-strip-dot" aria-hidden />
        <span className="extinct-strip-text">{t.extinctStrip.replace('{n}', String(dead))}</span>
        <span className="extinct-strip-act">{t.extinctReopen}</span>
      </button>
    );
  }

  return (
    <div className="modal-veil extinct-veil" role="presentation">
      <div
        className="settings-card extinct-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="extinct-title"
        ref={dialog}
      >
        <header className="extinct-head">
          <div className="extinct-mark" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <div>
            <h2 id="extinct-title" className="extinct-title">{t.extinctTitle}</h2>
            <p className="extinct-sub">
              {t.extinctSub
                .replace('{n}', String(dead))
                .replace('{day}', String(day))
                .replace('{year}', String(year))}
            </p>
          </div>
        </header>

        <div className="settings-body extinct-body">
          <p className="extinct-lede">{t.extinctLede}</p>

          <button
            className="extinct-way"
            type="button"
            disabled={!ways.arrive || busy !== null}
            onClick={() => void act('arrive')}
          >
            <span className="extinct-way-title">{t.extinctArrive}</span>
            <span className="extinct-way-text">
              {busy === 'arrive' ? t.extinctWorking : t.extinctArriveText.replace('{day}', String(day))}
            </span>
          </button>

          <button
            className={`extinct-way danger ${confirm === 'reset' ? 'armed' : ''}`}
            type="button"
            disabled={!ways.reset || busy !== null}
            onClick={() => void act('reset')}
          >
            <span className="extinct-way-title">{t.extinctReset}</span>
            <span className="extinct-way-text">
              {!ways.reset
                ? t.extinctOwnerOnly
                : busy === 'reset'
                  ? t.extinctWorking
                  : confirm === 'reset'
                    ? t.extinctResetArmed
                    : t.extinctResetText}
            </span>
          </button>

          {error && <p className="extinct-error" role="alert">{error}</p>}

          <div className="extinct-foot">
            <span className="extinct-world">
              {world?.name ?? '—'} · {t.year.toLowerCase()} {year} · {t.today.toLowerCase()} {day}
            </span>
            <button className="wide-btn ghost" type="button" onClick={() => setAside(true)}>
              {t.extinctAside}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
