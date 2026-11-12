import { useEffect, useState } from 'react';
import {
  BIOME_LIST, WORLD, weatherCategory, windCompass, worldTime,
} from '@ais/world';
import type { BodyView, ChronicleEvent, ConceptView, FrameInfo, PublicWorld, SessionUser } from '../types';
import { BodySheet, actionLabel, causeLabel } from './BodySheet';
import { TechniqueCard } from './Technique';
import { biomeLabel, dict, type Lang } from '../i18n';
import { HUMAN_HEIGHT_PX, ZOOM_LEVELS } from '../render/iso';
import { WeatherIcon, weatherKey } from './WeatherIcon';
import { ChevronIcon, CloseIcon } from './Icons';

export type DrawerKind = 'world' | 'chronicle' | 'codex' | 'inhabitants' | 'admin' | null;

interface Common {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  onClose: () => void;
}

export function Drawer({
  kind, onClose, lang, frame, world, user, chronicle, bodies, codex, selectedId, followingId,
  onSpeed, onReset, onExport, onSelect, onFollow,
}: Common & {
  kind: Exclude<DrawerKind, null>;
  chronicle: ChronicleEvent[];
  bodies: BodyView[];
  codex: ConceptView[];
  selectedId: string | null;
  followingId: string | null;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: () => void;
  onExport: () => void;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
}) {
  const t = dict(lang);
  const titles: Record<Exclude<DrawerKind, null>, string> = {
    world: t.world,
    chronicle: t.chronicle,
    codex: t.codex,
    inhabitants: t.inhabitants,
    admin: t.admin,
  };
  return (
    <aside className={`drawer drawer-${kind}`} aria-label={titles[kind]}>
      <div className="drawer-head">
        <div>
          <div className="eyebrow">{titles[kind]}</div>
          <div className="drawer-title">{kind === 'world' ? (world?.name ?? t.world) : titles[kind]}</div>
        </div>
        <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close}>
          <CloseIcon />
        </button>
      </div>
      <div className="drawer-body">
        {kind === 'world' && <WorldDrawer lang={lang} frame={frame} world={world} />}
        {kind === 'chronicle' && <ChronicleDrawer lang={lang} events={chronicle} />}
        {kind === 'codex' && <CodexDrawer lang={lang} codex={codex} />}
        {kind === 'inhabitants' && (
          <InhabitantsDrawer
            lang={lang}
            bodies={bodies}
            selectedId={selectedId}
            followingId={followingId}
            onSelect={onSelect}
            onFollow={onFollow}
          />
        )}
        {kind === 'admin' && (
          <AdminDrawer lang={lang} frame={frame} world={world} user={user} onSpeed={onSpeed} onReset={onReset} onExport={onExport} />
        )}
      </div>
    </aside>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  );
}

function WorldDrawer({ lang, frame, world }: { lang: Lang; frame: FrameInfo | null; world: PublicWorld | null }) {
  const t = dict(lang);
  const w = frame?.weather;
  const category = w ? weatherCategory(w) : 'clear';
  return (
    <>
      <div className="climate-card">
        <div className="climate-top">
          <div className="climate-icon"><WeatherIcon kind={category} size={40} /></div>
          <div>
            <div className="climate-temp">{w ? `${Math.round(w.temperature)}°` : '—'}</div>
            <div className="climate-kind">{w ? t[weatherKey(category)] : '—'}</div>
          </div>
          <div className="climate-time">
            {frame?.clock ? `${String(frame.clock.hour).padStart(2, '0')}:${String(frame.clock.minute).padStart(2, '0')}` : '—'}
            <span>{frame?.clock ? t[frame.clock.season] : ''}</span>
          </div>
        </div>
        <div className="stat-grid">
          <Stat label={t.humidity} value={w ? `${Math.round(w.humidity * 100)}%` : '—'} />
          <Stat label={t.pressure} value={w ? `${Math.round(w.pressure)} hPa` : '—'} />
          <Stat label={t.wind} value={w ? `${windCompass(w.windDir)} ${w.windSpeed.toFixed(0)} m/s` : '—'} />
          <Stat label={t.clouds} value={w ? `${Math.round(w.cloud * 100)}%` : '—'} />
          <Stat label={t.precipitation} value={w ? `${w.precipitation.toFixed(1)} mm/h` : '—'} />
          <Stat label={t.visibility} value={w ? `${Math.round(w.visibility * 100)}%` : '—'} />
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.terrain}</div>
        <div className="stat-grid two">
          <Stat label={t.biome} value={frame ? biomeLabel(frame.camera.biome, lang) : '—'} />
          <Stat label={t.elevation} value={frame ? `${Math.round(frame.camera.height)} m` : '—'} />
          <Stat label={t.coordinates} value={frame ? `${frame.camera.x}, ${frame.camera.y}` : '—'} />
          <Stat
            label={t.water}
            value={
              world?.spawn?.waterKind
                ? `${t[`waterKind${world.spawn.waterKind.charAt(0).toUpperCase()}${world.spawn.waterKind.slice(1)}`] ?? world.spawn.waterKind} · ${Math.round(world.spawn.waterDistance)} m`
                : t.noWater
            }
          />
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.legend}</div>
        <div className="legend-grid">
          {BIOME_LIST.map((b) => (
            <div className="legend-item" key={b.id}>
              <span className="swatch" style={{ background: b.minimap }} />
              <span>{biomeLabel(b.id, lang)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="note-block">
        <div className="note-mark">t = 0</div>
        <p>{t.nakedPlanet}</p>
      </div>
    </>
  );
}

const eventKey: Record<string, string> = {
  rain: 'eventRain',
  snow: 'eventSnow',
  storm: 'eventStorm',
  fog: 'eventFog',
  frost: 'eventFrost',
  heat: 'eventHeat',
  wind: 'eventWind',
  clear: 'eventClear',
  flood: 'eventFlood',
  death: 'eventDeath',
  injury: 'eventInjury',
  birth: 'eventBirth',
  technique: 'eventTechnique',
};

function ChronicleDrawer({ lang, events }: { lang: Lang; events: ChronicleEvent[] }) {
  const t = dict(lang);
  const [filter, setFilter] = useState('all');
  const shown = events.filter((e) => filter === 'all' || e.kind === filter);
  return (
    <>
      {events.length > 0 && (
        <div className="filter-row">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t.filter}>
            <option value="all">{t.filter}: all</option>
            {[...new Set(events.map((e) => e.kind))].map((k) => (
              <option key={k} value={k}>{t[eventKey[k] ?? k] ?? k}</option>
            ))}
          </select>
          <span className="count-pill">{shown.length}</span>
        </div>
      )}
      {shown.length === 0 ? (
        <div className="empty-state">
          <div className="empty-glyph">✳</div>
          <p>{t.eventsEmpty}</p>
        </div>
      ) : (
        <div className="timeline">
          {shown.map((e) => {
            const time = worldTime(e.tick);
            return (
              <article className="event" key={e.id}>
                <div className="event-dot" data-kind={e.kind} />
                <div className="event-main">
                  <div className="event-title">{t[eventKey[e.kind] ?? e.kind] ?? e.kind}</div>
                  <div className="event-meta">
                    {t.year} {time.year} · {t.today} {time.dayOfYear} · {String(time.hour).padStart(2, '0')}:{String(time.minute).padStart(2, '0')}
                    <span className="severity">{Math.round(e.severity * 100)}%</span>
                  </div>
                  <details>
                    <summary>{t.details}</summary>
                    <pre>{JSON.stringify(e.data, null, 2)}</pre>
                  </details>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

/**
 * The Codex: the world's model of itself.
 *
 * It renders whatever is in the world, from the records themselves — no section
 * is filled by hand and none is filled with content. At t=0 it is empty; later
 * it holds what somebody has worked out, with the trials that decided it and
 * the body that proposed it. The sections that have no mechanism yet say so
 * instead of pretending to be a list.
 */
function CodexDrawer({ lang, codex }: { lang: Lang; codex: ConceptView[] }) {
  const t = dict(lang);
  const sections = [t.lexicon, t.institutions, t.places];
  return (
    <>
      {codex.length === 0 ? (
        <div className="empty-state compact">
          <div className="empty-glyph">◇</div>
          <p>{t.emptyOntology}</p>
        </div>
      ) : (
        <>
          <div className="filter-row">
            <span className="section-title">{t.concepts}</span>
            <span className="count-pill">{codex.length}</span>
          </div>
          <ul className="technique-list">
            {codex.map((record) => (
              <TechniqueCard key={record.id} lang={lang} view={record} holders={record.holders} origin={record.origin} />
            ))}
          </ul>
          <p className="sheet-hint">{t.inventedHint}</p>
        </>
      )}
      {sections.map((s) => (
        <details className="codex-section" key={s}>
          <summary>
            <ChevronIcon width={14} height={14} />
            <span>{s}</span>
            <span className="count-pill">0</span>
          </summary>
          <div className="codex-empty">{t.notYet}</div>
        </details>
      ))}
    </>
  );
}

/**
 * The inhabitants: every body in the world, with the one thing a player needs to
 * find one — its needs and what it is doing — and two ways to reach it: centre
 * the map on it, or hold the camera on it.
 *
 * The list is a window, never a task list: nothing here is assigned to the
 * player and nothing is graded.
 */
function InhabitantsDrawer({
  lang, bodies, selectedId, followingId, onSelect, onFollow,
}: {
  lang: Lang;
  bodies: BodyView[];
  selectedId: string | null;
  followingId: string | null;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
}) {
  const t = dict(lang);
  const [query, setQuery] = useState('');
  const [phase, setPhase] = useState<'all' | 'child' | 'adult' | 'elder'>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const alive = bodies.filter((b) => b.alive);
  const visible = bodies.filter((b) => {
    if (phase !== 'all') {
      const life = b.ageYears < 14 ? 'child' : b.ageYears > 55 ? 'elder' : 'adult';
      if (life !== phase) return false;
    }
    if (!query.trim()) return true;
    // A body has no name to search: the query matches its identity and its
    // state, which is all the world holds.
    const hay = `${b.id} ${b.sex} ${b.action} ${b.ageYears.toFixed(0)}`;
    return hay.toLowerCase().includes(query.trim().toLowerCase());
  });
  const open = bodies.find((b) => b.id === openId) ?? null;
  return (
    <>
      <div className="search-row">
        <input
          placeholder={t.search}
          aria-label={t.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <span className="count-pill" title={t.population}>{alive.length}</span>
      </div>
      <div className="filter-row">
        {(['all', 'child', 'adult', 'elder'] as const).map((key) => (
          <button
            key={key}
            className={`chip ${phase === key ? 'active' : ''}`}
            onClick={() => setPhase(key)}
          >
            {key === 'all' ? t.lifeAll : key === 'child' ? t.lifeChild : key === 'adult' ? t.lifeAdult : t.lifeElder}
          </button>
        ))}
      </div>
      {bodies.length === 0 ? (
        <div className="empty-state">
          <div className="empty-glyph">◌</div>
          <p>{t.emptyInhabitants}</p>
        </div>
      ) : (
        <ul className="body-list">
          {visible.map((b) => {
            const life = b.ageYears < 14 ? t.lifeChild : b.ageYears > 55 ? t.lifeElder : t.lifeAdult;
            const worst = Math.min(b.water, b.energy, b.warmth, b.health);
            return (
              <li key={b.id} className={`body-row ${b.id === selectedId ? 'selected' : ''} ${b.alive ? '' : 'dead'}`}>
                <button className="body-main" onClick={() => { onSelect(b.id); setOpenId(b.id); }}>
                  <span className={`body-dot ${worst < 0.25 ? 'bad' : worst < 0.55 ? 'warn' : 'good'}`} />
                  <span className="body-lines">
                    <span className="body-line-1">
                      {b.sex === 'female' ? t.female : t.male} · {Math.floor(b.ageYears)} {t.years} · {life}
                      {b.pregnancyDays != null ? ` · ${t.pregnancy}` : ''}
                    </span>
                    <span className="body-line-2">
                      {b.alive ? actionLabel(lang, b.action) : `${t.deadNow}: ${causeLabel(lang, b.cause)}`}
                      {' · '}
                      {b.water < 0.3 ? `${t.bodyWater} ${Math.round(b.water * 100)}%` : `${Math.round(b.energy * 100)}%`}
                    </span>
                  </span>
                  <span className="body-id mono">#{b.id}</span>
                </button>
                <button
                  className={`icon-btn ghost ${b.id === followingId ? 'active' : ''}`}
                  title={t.follow}
                  aria-label={`${t.follow} #${b.id}`}
                  onClick={() => onFollow(b.id === followingId ? null : b.id)}
                >
                  <TargetIconMini />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {open ? (
        <BodySheet
          lang={lang}
          body={open}
          following={open.id === followingId}
          onFollow={() => onFollow(open.id === followingId ? null : open.id)}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </>
  );
}

function TargetIconMini() {
  return (
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
      <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="10" cy="10" r="1.9" fill="currentColor" />
      <path d="M10 1.6v3.2M10 15.2v3.2M1.6 10h3.2M15.2 10h3.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

interface WillEntry {
  tick: number;
  bodyId: string;
  model: string;
  latencyMs: number;
  accepted: boolean;
  reason: string | null;
  intention: { action: string; minutes: number } | null;
}

interface WillPayload {
  status: {
    enabled: boolean;
    asked: number;
    accepted: number;
    refused: number;
    journal: number;
    cadenceMinutes: number;
    lastError: string | null;
    llm: { chain: string[][]; calls: number; ok: number; failed: number; breaker: string; lastModel: string | null };
  };
  entries: WillEntry[];
}

/**
 * The will of the world, as the administrator sees it: whether the engine is
 * allowed to ask, what it asked, what the bodies were ordered to do, and why an
 * answer was refused. No goal is written here — an order is a primitive action
 * of the body layer, never a task.
 */
function WillPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [state, setState] = useState<WillPayload | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = (): void => {
    fetch('/api/admin/will?limit=5', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => { setState(data as WillPayload); setProblem(null); })
      .catch((err: Error) => setProblem(err.message));
  };
  useEffect(() => { load(); }, []);
  return (
    <div className="panel-block">
      <div className="section-title">{t.will}</div>
      {state ? (
        <>
          <p className="sheet-hint">{state.status.enabled ? t.willOn : t.willOff}</p>
          <div className="stat-grid two mono">
            <Stat label={t.willAsked} value={String(state.status.asked)} />
            <Stat label={t.willAccepted} value={String(state.status.accepted)} />
            <Stat label={t.willRefused} value={String(state.status.refused)} />
            <Stat label={t.willJournal} value={String(state.status.journal)} />
          </div>
          {state.status.llm.chain.length ? (
            <p className="sheet-hint mono">{t.willChain}: {state.status.llm.chain.map((g) => g.join(' | ')).join(' → ')}</p>
          ) : null}
          {state.status.lastError ? <p className="sheet-cause">{t.willLastError}: {state.status.lastError}</p> : null}
          <div className="section-title">{t.willLast}</div>
          {state.entries.length === 0 ? (
            <p className="sheet-empty">{t.willEmpty}</p>
          ) : (
            <ul className="aware-list">
              {state.entries.map((entry) => (
                <li key={`${entry.tick}-${entry.bodyId}`} className="aware-row">
                  <span className="mono">#{entry.bodyId}</span>
                  <span>{entry.intention ? actionLabel(lang, entry.intention.action) : entry.reason ?? '—'}</span>
                  <span className="mono aware-note">{entry.model}</span>
                  <span className="mono aware-distance">{Math.round(entry.tick)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : problem ? (
        <p className="sheet-cause">{problem}</p>
      ) : null}
      <button className="chip" onClick={load}>{t.willRefresh}</button>
    </div>
  );
}

function AdminDrawer({
  lang, frame, world, user, onSpeed, onReset, onExport,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: () => void;
  onExport: () => void;
}) {
  const t = dict(lang);
  const [confirm, setConfirm] = useState(false);
  if (user?.role !== 'admin') {
    return <div className="empty-state"><div className="empty-glyph">⛨</div><p>{t.adminOnly}</p></div>;
  }
  return (
    <>
      <div className="panel-block">
        <div className="section-title">{t.speed}</div>
        <div className="admin-speed">
          <button className="chip" onClick={() => onSpeed(world?.speed ?? 1, true)}>{t.pause}</button>
          {WORLD.SPEED_PRESETS.map((s) => (
            <button
              className={`chip ${world?.speed === s && !world.paused ? 'active' : ''}`}
              key={s}
              onClick={() => onSpeed(s, false)}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.diagnostics}</div>
        <div className="stat-grid two mono">
          <Stat label={t.seed} value={world ? String(world.seed) : '—'} />
          <Stat label={t.tick} value={world ? String(Math.round(world.tick)) : '—'} />
          <Stat label={t.chunks} value={frame ? `${frame.drawnChunks} / ${frame.chunks}` : '—'} />
          <Stat label={t.sprites} value={frame ? String(frame.sprites) : '—'} />
          <Stat label={t.fps} value={frame ? String(frame.fps) : '—'} />
          <Stat label={t.renderer} value={frame ? frame.renderer : '—'} />
          <Stat label={t.zoom} value={frame ? `${frame.zoom}×` : '—'} />
          <Stat label={t.humanScale} value={frame ? `${Math.round(frame.humanPx)} px` : '—'} />
        </div>
      </div>

      <WillPanel lang={lang} />

      <div className="panel-block">
        <div className="section-title">Scale</div>
        <div className="param-list">
          <div><span>TILE_PX</span><code>64 × 32</code></div>
          <div><span>LEVEL_PX</span><code>{WORLD.LEVEL_PX} px</code></div>
          <div><span>HUMAN_HEIGHT_PX</span><code>{HUMAN_HEIGHT_PX} px</code></div>
          <div><span>ZOOM_LEVELS</span><code>{ZOOM_LEVELS.join(' / ')}</code></div>
          <div><span>CHUNK_TILES</span><code>{WORLD.CHUNK_TILES}</code></div>
        </div>
      </div>

      <div className="panel-block">
        <div className="section-title">{t.exportSnapshot}</div>
        <button className="wide-btn" onClick={onExport}>{t.exportSnapshot}</button>
        <div className="section-title danger-title">{t.resetWorld}</div>
        {confirm ? (
          <div className="confirm-box">
            <p>{t.resetWarning}</p>
            <div className="confirm-actions">
              <button className="danger-btn" onClick={() => { setConfirm(false); onReset(); }}>{t.confirmReset}</button>
              <button className="wide-btn ghost" onClick={() => setConfirm(false)}>{t.cancel}</button>
            </div>
          </div>
        ) : (
          <button className="wide-btn danger-outline" onClick={() => setConfirm(true)}>{t.resetWorld}</button>
        )}
      </div>
    </>
  );
}


