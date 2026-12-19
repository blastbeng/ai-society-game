import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { WORLD, maxLiveSpeedFor } from '@ais/world';

/**
 * The observation multiplier, as a dropdown.
 *
 * The ladder offered is `WORLD.SPEED_PRESETS` (doubling at every step) up to
 * the fastest rung this host can actually live (`maxLiveSpeedFor` with the
 * world's own tick cadence): with the four-hour day and the 250 ms tick that is
 * 1× … 512×. Offering the rungs above it was a lie — the server snapped them
 * back down to 512× — and the header must only offer what the world will keep.
 *
 * It is a keyboard widget, not a `<select>`: the browser's own menu cannot be
 * themed, and a native select on a dark map is a white rectangle from another
 * program. Arrow keys move, Home/End jump to the ends, Escape closes, Tab
 * leaves, and every row is a button so Enter and Space work without a handler.
 */
export function SpeedMenu(props: {
  speed: number;
  paused: boolean;
  label: string;
  onChange: (speed: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();
  const liveMax = maxLiveSpeedFor();
  const speeds = WORLD.SPEED_PRESETS.filter((s) => s <= liveMax);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  /** Arrow keys walk the ladder the way a list walks: one step, then the ends. */
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const rows = [...(box.current?.querySelectorAll<HTMLButtonElement>('.speed-item') ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number): void => {
      const next = rows[Math.max(0, Math.min(rows.length - 1, i))];
      next?.focus();
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); go(at < 0 ? 0 : at + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); go(at < 0 ? rows.length - 1 : at - 1); }
    else if (e.key === 'Home') { e.preventDefault(); go(0); }
    else if (e.key === 'End') { e.preventDefault(); go(rows.length - 1); }
  };

  const pick = (speed: number): void => {
    setOpen(false);
    props.onChange(speed);
  };

  return (
    <div className={`speed-select ${open ? 'open' : ''}`} ref={box}>
      <button
        type="button"
        className={`speed-select-btn ${props.paused ? 'dim' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        title={props.label}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="speed-value">{props.speed}×</span>
        <svg className="speed-caret" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="speed-menu" role="listbox" id={listId} aria-label={props.label} onKeyDown={onKey}>
          {speeds.map((s) => (
            <button
              key={s}
              type="button"
              role="option"
              aria-selected={s === props.speed}
              className={`speed-item ${s === props.speed ? 'active' : ''}`}
              onClick={() => pick(s)}
            >
              {s}×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
