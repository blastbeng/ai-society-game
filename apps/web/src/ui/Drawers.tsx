import { useEffect, useState } from 'react';
import {
  BIOME_LIST, WORLD, weatherCategory, windCompass, worldTime,
} from '@ais/world';
import type {
  BodyView, ChronicleEvent, CollectiveView, ConceptView, FrameInfo, LlmCatalogue, LlmLogEntry, LlmPayload,
  GiftView, LlmProbeResult, PublicWorld, SessionUser} from '../types';
import { api } from '../api';
import { BodySheet, actionLabel, causeLabel } from './BodySheet';
import { TechniqueCard } from './Technique';
import { biomeLabel, dict, type Lang } from '../i18n';
import { HUMAN_HEIGHT_PX, ZOOM_LEVELS } from '../render/iso';
import { WeatherIcon, weatherKey } from './WeatherIcon';
import { ChevronIcon, CloseIcon } from './Icons';
import { SpeedMenu } from './SpeedMenu';
import { ErrorBoundary } from './ErrorBoundary';

export type DrawerKind = 'world' | 'chronicle' | 'codex' | 'inhabitants' | 'admin' | null;

interface Common {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  onClose: () => void;
}

export function Drawer({
  kind, onClose, lang, frame, world, user, chronicle, bodies, codex, collectives, selectedId, followingId,
  onSpeed, onReset, onExport, onSelect, onFollow, onRename, worldAdmin, onAnswer, onGift,
}: Common & {
  kind: Exclude<DrawerKind, null>;
  chronicle: ChronicleEvent[];
  bodies: BodyView[];
  codex: ConceptView[];
  collectives: CollectiveView[];
  selectedId: string | null;
  followingId: string | null;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: (seed?: number) => void;
  onExport: () => void;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
  onRename: (name: string) => void;
  worldAdmin: boolean;
  /** A line a body answered, for the bubble over its head on the map. */
  onAnswer: (bodyId: string, answer: string) => void;
  /** Matter changed a body's stores: the sheet's numbers are stale. */
  onGift: (gift: GiftView) => void;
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
        {/* One section at a time, and a section that throws is contained: the
            map behind it keeps running instead of the whole screen going black. */}
        <ErrorBoundary
          key={kind}
          title={t.panelFailed}
          hint={t.panelFailedHint}
          retry={t.panelRetry}
        >
        {kind === 'world' && <WorldDrawer lang={lang} frame={frame} world={world} />}
        {kind === 'chronicle' && <ChronicleDrawer lang={lang} events={chronicle} />}
        {kind === 'codex' && <CodexDrawer lang={lang} codex={codex} collectives={collectives} />}
        {kind === 'inhabitants' && (
          <InhabitantsDrawer
            lang={lang}
            bodies={bodies}
            selectedId={selectedId}
            followingId={followingId}
            onSelect={onSelect}
            onFollow={onFollow}
            onAnswer={onAnswer}
            onGift={onGift}
          />
        )}
        {kind === 'admin' && (
          <AdminDrawer lang={lang} frame={frame} world={world} user={user} worldAdmin={worldAdmin} onSpeed={onSpeed} onReset={onReset} onExport={onExport} onRename={onRename} />
        )}
        </ErrorBoundary>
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
  word: 'eventWord',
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
function CodexDrawer({ lang, codex, collectives }: { lang: Lang; codex: ConceptView[]; collectives: CollectiveView[] }) {
  const t = dict(lang);
  // The lexicon is folded out of the words the bodies actually say; there is no
  // separate list and nothing is filled in by hand. A word nobody says does not
  // exist, and one idea can have as many words as there are groups that named it.
  const words = new Map<string, { word: string; kind: string; holders: number }>();
  for (const record of codex) {
    for (const entry of record.words) {
      const held = words.get(entry.word);
      if (held) held.holders += entry.holders;
      else words.set(entry.word, { word: entry.word, kind: entry.kind, holders: entry.holders });
    }
  }
  const vocabulary = [...words.values()].sort((a, b) => b.holders - a.holders || (a.word < b.word ? -1 : 1));
  // Sections that have no mechanism yet say so instead of pretending to be a
  // list. The lexicon is not one of them any more.
  const silentSections = [t.institutions, t.places];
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
      <details className="codex-section" open={vocabulary.length > 0}>
        <summary>
          <ChevronIcon width={14} height={14} />
          <span>{t.lexicon}</span>
          <span className="count-pill">{vocabulary.length}</span>
        </summary>
        {vocabulary.length === 0 ? (
          <div className="codex-empty">{t.notYet}</div>
        ) : (
          <ul className="word-list">
            {vocabulary.map((entry) => (
              <li className="word" key={entry.word}>
                <span className="word-name">{entry.word}</span>
                {entry.kind ? <span className="word-kind">{entry.kind}</span> : null}
                <span className="word-holders">
                  {entry.holders} {entry.holders === 1 ? t.holdersOne : t.holdersMany}
                </span>
              </li>
            ))}
          </ul>
        )}
      </details>
      {/*
        Decisions taken together (S4): what a group of bodies with the same need
        failing decided for all of them, as the chronicle recorded it. It is a
        page of history — the rows live in the chronicle — and it is not a task,
        a rule or a role: the world assigns nothing to anybody here.
      */}
      <details className="codex-section" open={collectives.length > 0}>
        <summary>
          <ChevronIcon width={14} height={14} />
          <span>{t.decisions}</span>
          <span className="count-pill">{collectives.length}</span>
        </summary>
        {collectives.length === 0 ? (
          <div className="codex-empty">{t.decisionsEmpty}</div>
        ) : (
          <>
            <ul className="word-list">
              {collectives.map((entry, i) => (
                <li className="word" key={`${entry.tick}-${i}`}>
                  <span className="word-name">{entry.action ?? '—'}</span>
                  {entry.need ? <span className="word-kind">{entry.need}</span> : null}
                  <span className="word-holders">
                    {entry.size ?? 0} {t.decisionsMinds}
                    {entry.diverged ? ` · ${entry.diverged} ${t.decisionsDiverged}` : ''}
                    {` · ${entry.via === 'model' ? t.decisionsByModel : t.decisionsByOutcome}`}
                  </span>
                </li>
              ))}
            </ul>
            <p className="sheet-hint">{t.decisionsHint}</p>
          </>
        )}
      </details>
      {silentSections.map((s) => (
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
  lang, bodies, selectedId, followingId, onSelect, onFollow, onAnswer, onGift,
}: {
  lang: Lang;
  bodies: BodyView[];
  selectedId: string | null;
  followingId: string | null;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
  onAnswer: (bodyId: string, answer: string) => void;
  onGift: (gift: GiftView) => void;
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
          onAnswer={onAnswer}
          onGift={onGift}
          withTalk={false}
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
          <p className="sheet-hint">{state.status?.enabled ? t.willOn : t.willOff}</p>
          <div className="stat-grid two mono">
            <Stat label={t.willAsked} value={String(state.status?.asked ?? 0)} />
            <Stat label={t.willAccepted} value={String(state.status?.accepted ?? 0)} />
            <Stat label={t.willRefused} value={String(state.status?.refused ?? 0)} />
            <Stat label={t.willJournal} value={String(state.status?.journal ?? 0)} />
          </div>
          {(state.status?.llm?.chain ?? []).length ? (
            <p className="sheet-hint mono">{t.willChain}: {(state.status?.llm?.chain ?? []).map((g) => g.join(' | ')).join(' → ')}</p>
          ) : null}
          {state.status?.lastError ? <p className="sheet-cause">{t.willLastError}: {state.status.lastError}</p> : null}
          <div className="section-title">{t.willLast}</div>
          {(state.entries ?? []).length === 0 ? (
            <p className="sheet-empty">{t.willEmpty}</p>
          ) : (
            <ul className="aware-list">
              {(state.entries ?? []).map((entry) => (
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

interface LlmModelEdit { id: string; baseUrl: string; apiKey: string; hasKey: boolean }
interface LlmHeaderEdit { name: string; value: string }
interface LlmFormState {
  baseUrl: string;
  apiKey: string;
  clearKey: boolean;
  timeoutMs: string;
  budgetPerMinute: string;
  maxTokens: string;
  jsonMode: boolean;
  chain: string;
  fastChain: string;
  visionChain: string;
  headers: LlmHeaderEdit[];
  models: LlmModelEdit[];
}

function llmFormFrom(payload: LlmPayload): LlmFormState {
  const config = payload.config;
  return {
    baseUrl: config.baseUrl,
    apiKey: '',
    clearKey: false,
    timeoutMs: String(config.timeoutMs),
    budgetPerMinute: String(config.budgetPerMinute),
    maxTokens: String(config.maxTokens),
    jsonMode: config.jsonMode,
    chain: config.chainSpec ?? '',
    fastChain: config.fastChainSpec ?? '',
    visionChain: config.visionChainSpec ?? '',
    headers: Object.entries(config.headers)
      .filter(([name]) => name.toLowerCase() !== 'cache-control')
      .map(([name, value]) => ({ name, value })),
    models: config.models.map((model) => ({ id: model.id, baseUrl: model.baseUrl ?? '', apiKey: '', hasKey: model.hasKey })),
  };
}

/** A chain spec as the admin reads it: groups in order, models inside a group. */
function chainGroups(spec: string): string[][] {
  return spec
    .split(',')
    .map((group) => group.split('|').map((id) => id.trim()).filter(Boolean))
    .filter((group) => group.length > 0);
}

/** How long a benched model still has to serve, in seconds, or 0. */
function secondsLeft(until: number): number {
  return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
}

/**
 * One chain, with the two things an operator needs beside the text area: what
 * the chain *means* (groups and order) and which of its ids the gateway does not
 * serve. A chain is a claim about what exists, so the panel must show the claim
 * and its evidence in the same place.
 */
function ChainField({
  label, value, onChange, hint, unknownLabel, unknown, benched,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  hint: string;
  unknownLabel: string;
  unknown: string[];
  benched: Set<string>;
}) {
  return (
    <div className="llm-chain">
      <label className="field">
        <span>{label}</span>
        <textarea value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} rows={2} aria-label={label} />
      </label>
      <p className="sheet-hint">{hint}</p>
      <div className="llm-chain-preview mono">
        {chainGroups(value).map((group, index) => (
          <span className="llm-group" key={`${group.join('|')}-${index}`}>
            {index > 0 ? <span className="llm-arrow" aria-hidden="true">→</span> : null}
            {group.map((id) => (
              <span
                className={`llm-chip${id.includes('*') ? ' surface' : ''}${benched.has(id) ? ' benched' : ''}`}
                key={id}
                title={benched.has(id) ? 'benched' : id.includes('*') ? 'provider surface' : id}
              >
                {id}
              </span>
            ))}
          </span>
        ))}
      </div>
      {unknown.length > 0 ? <p className="sheet-cause">{unknownLabel}: {unknown.join(', ')}</p> : null}
    </div>
  );
}

/**
 * The gateway, for the master admin only.
 *
 * It is not a world's property: the panel says so, the API enforces it, and the
 * key is write-only — typed once, stored encrypted, never returned. The model
 * list is read from the gateway's own OpenAI-compatible `/models` (and the
 * capabilities from `/model/info`), never from a file, so what the panel edits
 * is what the deployment actually serves.
 *
 * The panel is organised the way the configuration is: the connection, the three
 * chains (world, chat, vision), the per-model overrides, the headers, then what
 * the gateway answered and what it refused. Nothing here is decorative: every
 * number is a fact the client produced.
 */
function LlmPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [payload, setPayload] = useState<LlmPayload | null>(null);
  const [form, setForm] = useState<LlmFormState | null>(null);
  const [logs, setLogs] = useState<LlmLogEntry[]>([]);
  const [probes, setProbes] = useState<LlmProbeResult[] | null>(null);
  const [catalogue, setCatalogue] = useState<LlmCatalogue | null>(null);
  const [pick, setPick] = useState('');
  const [filter, setFilter] = useState('');
  const [showCatalogue, setShowCatalogue] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const absorb = (next: LlmPayload): void => {
    setPayload(next);
    setForm(llmFormFrom(next));
  };
  const refreshLogs = (): void => {
    api.llm.logs(30).then((r) => setLogs(r.entries)).catch(() => undefined);
  };
  // The list of models is the gateway's answer, not a file next to it: it is
  // fetched together with the configuration, so the panel never shows an id the
  // deployment no longer serves.
  const load = (): void => {
    setBusy('load');
    Promise.all([
      api.llm.get(),
      api.llm.logs(30),
      api.llm.catalogue().catch((err: Error) => ({ models: [], chat: [], vision: [], error: err.message, fetchedAt: null, source: '' })),
    ])
      .then(([next, lines, list]) => {
        absorb(next);
        setLogs(lines.entries);
        setCatalogue(list);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(null));
  };
  useEffect(load, []);

  const patch = (part: Partial<LlmFormState>): void => setForm((f) => (f ? { ...f, ...part } : f));
  const patchModel = (index: number, part: Partial<LlmModelEdit>): void =>
    setForm((f) => (f ? { ...f, models: f.models.map((m, i) => (i === index ? { ...m, ...part } : m)) } : f));
  const patchHeader = (index: number, part: Partial<LlmHeaderEdit>): void =>
    setForm((f) => (f ? { ...f, headers: f.headers.map((h, i) => (i === index ? { ...h, ...part } : h)) } : f));

  const save = (): void => {
    if (!form) return;
    setBusy('save');
    setNotice(null);
    setError(null);
    const body = {
      baseUrl: form.baseUrl.trim(),
      timeoutMs: Number(form.timeoutMs),
      budgetPerMinute: Number(form.budgetPerMinute),
      maxTokens: Number(form.maxTokens),
      jsonMode: form.jsonMode,
      chain: form.chain.trim(),
      fastChain: form.fastChain.trim(),
      visionChain: form.visionChain.trim(),
      headers: Object.fromEntries(form.headers.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h.value])),
      models: form.models.filter((m) => m.id.trim()).map((m) => ({
        id: m.id.trim(),
        ...(m.baseUrl.trim() ? { baseUrl: m.baseUrl.trim() } : {}),
        ...(m.apiKey ? { apiKey: m.apiKey } : {}),
      })),
      ...(form.apiKey ? { apiKey: form.apiKey } : form.clearKey ? { apiKey: '' } : {}),
    };
    api.llm.save(body)
      .then((next) => { absorb(next); setNotice(t.llmSaved); refreshLogs(); })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(null));
  };

  const probe = (models?: string[]): void => {
    setBusy('probe');
    setProbes(null);
    api.llm.probe(models)
      .then((r) => { setProbes(r.results); refreshLogs(); })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(null));
  };

  const loadCatalogue = (): void => {
    setBusy('catalogue');
    api.llm.catalogue(true)
      .then(setCatalogue)
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(null));
  };

  const addToChain = (which: 'primary' | 'fast' | 'vision'): void => {
    if (!form || !pick) return;
    const current = which === 'primary' ? form.chain : which === 'fast' ? form.fastChain : form.visionChain;
    const next = current.trim() ? `${current.trim()}|${pick}` : pick;
    patch(which === 'primary' ? { chain: next } : which === 'fast' ? { fastChain: next } : { visionChain: next });
  };

  /** The documented chains, placed in the form: the admin still decides to save. */
  const restoreDefaults = (): void => {
    const defaults = payload?.metrics?.defaults;
    if (!defaults) return;
    patch({
      chain: defaults.chain,
      fastChain: defaults.fastChain,
      visionChain: defaults.visionChain,
    });
    setNotice(t.llmRestored);
  };

  // Every id the panel edits can be checked against what `/models` actually
  // answers. A model with its own endpoint is exempt: it is not in this
  // catalogue by definition, and neither is a surface, which is checked by
  // counting what it expands to instead.
  const known = catalogue && !catalogue.error ? new Set(catalogue.models) : catalogue && catalogue.models.length ? new Set(catalogue.models) : null;
  const splitChain = (spec: string): string[] =>
    spec.split(',').flatMap((group) => group.split('|')).map((id) => id.trim()).filter(Boolean);
  const overridden = new Set(form?.models.filter((m) => m.baseUrl.trim()).map((m) => m.id.trim()) ?? []);
  const unknownIn = (spec: string): string[] =>
    known ? [...new Set(splitChain(spec))].filter((id) => !id.includes('*') && !known.has(id) && !overridden.has(id)) : [];
  const benched = new Set(
    Object.entries(payload?.metrics?.models ?? {})
      .filter(([, health]) => secondsLeft(health.blacklistedUntil) > 0)
      .map(([id]) => id),
  );
  const blacklist = Object.entries(payload?.metrics?.models ?? {})
    .filter(([, health]) => health.failures > 0)
    .sort((a, b) => secondsLeft(b[1].blacklistedUntil) - secondsLeft(a[1].blacklistedUntil));

  if (!payload || !form) {
    return (
      <div className="panel-block">
        <div className="section-title">{t.llmTitle}</div>
        {error ? <p className="sheet-cause">{error}</p> : <p className="sheet-hint">{t.authenticating}</p>}
        <button className="chip" onClick={load}>{t.llmReload}</button>
      </div>
    );
  }

  const metrics = payload.metrics;
  // The panel and the server ship together, but a field the running server does
  // not send yet must not blank the screen: an absent fact is shown as absent.
  const catalogueStats = metrics.catalogue ?? { models: 0, chat: 0, vision: 0, fetchedAt: null, error: null };
  const surfaces = metrics.surfaces ?? [];
  const catalogueIds = (catalogue?.models ?? []).filter((id) => !filter.trim() || id.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <div className="panel-block llm-panel">
      <div className="section-title">
        {t.llmTitle}
        <span className="section-count">{t.llmMasterOnly}</span>
      </div>
      <p className="sheet-hint">{t.llmShared}</p>

      <div className="stat-grid two mono">
        <Stat label={t.llmState} value={metrics.enabled ? t.llmOn : t.llmOff} />
        <Stat label={t.llmBreaker} value={metrics.breaker} />
        <Stat label={t.llmOk} value={String(metrics.ok)} />
        <Stat label={t.llmFailed} value={String(metrics.failed)} />
        <Stat label={t.llmBudget} value={`${metrics.budgetWindow}/${payload.config.budgetPerMinute}`} />
        <Stat label={t.llmScope} value={String(payload.scope.worlds)} />
      </div>
      <p className="sheet-hint mono">
        {t.llmAnswer}: {metrics.lastModel ?? '—'}
        {surfaces.length ? ` · ${t.llmSurfaces}: ${surfaces.join(', ')}` : ''}
        {` · ${t.llmCatalogueStats}: ${catalogueStats.chat}/${catalogueStats.models}`}
        {catalogueStats.vision ? ` (+${catalogueStats.vision} ${t.llmVisionModels})` : ''}
      </p>
      {(metrics.refusedSurfaces ?? []).map((refusal) => (
        <p className="sheet-cause" key={refusal.surface}>
          {refusal.surface}/* — {t.llmRefusedSurface} ({refusal.reason}, {Math.max(0, Math.ceil((refusal.until - Date.now()) / 1000))}s)
        </p>
      ))}
      {metrics.lastError ? <p className="sheet-cause">{t.willLastError}: {metrics.lastError}</p> : null}
      {catalogueStats.error ? <p className="sheet-cause">{t.llmCatalogueError}: {catalogueStats.error}</p> : null}

      <div className="section-title">{t.llmConnection}</div>
      <div className="field-grid">
        <label className="field">
          <span>{t.llmBaseUrl}</span>
          <input value={form.baseUrl} onChange={(e) => patch({ baseUrl: e.target.value })} spellCheck={false} />
        </label>
        <label className="field">
          <span>{t.llmKey}</span>
          <input
            type="password"
            autoComplete="new-password"
            placeholder={payload.config.apiKeySet ? `${payload.config.apiKeyMasked} — ${t.llmKeyKeep}` : t.llmNoKey}
            value={form.apiKey}
            onChange={(e) => patch({ apiKey: e.target.value, clearKey: false })}
          />
        </label>
        <label className="field">
          <span>{t.llmTimeout}</span>
          <input type="number" min={500} max={120000} value={form.timeoutMs} onChange={(e) => patch({ timeoutMs: e.target.value })} />
        </label>
        <label className="field">
          <span>{t.llmBudgetField}</span>
          <input type="number" min={1} max={600} value={form.budgetPerMinute} onChange={(e) => patch({ budgetPerMinute: e.target.value })} />
        </label>
        <label className="field">
          <span>{t.llmMaxTokens}</span>
          <input type="number" min={32} max={4096} value={form.maxTokens} onChange={(e) => patch({ maxTokens: e.target.value })} />
        </label>
        <label className="field toggle-field">
          <span>{t.llmJson}</span>
          <input type="checkbox" checked={form.jsonMode} onChange={(e) => patch({ jsonMode: e.target.checked })} />
        </label>
      </div>
      {payload.config.apiKeySet ? (
        <button
          className={`chip ${form.clearKey ? 'active' : ''}`}
          onClick={() => patch({ clearKey: !form.clearKey, apiKey: '' })}
        >
          {t.llmClearKey}
        </button>
      ) : null}

      <div className="section-title">{t.llmChains}</div>
      <p className="sheet-hint">{t.llmChainLegend}</p>
      <p className="sheet-hint">{t.llmSurfaceLegend}</p>
      <ChainField
        label={t.llmChain}
        value={form.chain}
        onChange={(next) => patch({ chain: next })}
        hint={t.llmChainHint}
        unknownLabel={t.llmUnknownModels}
        unknown={unknownIn(form.chain)}
        benched={benched}
      />
      <ChainField
        label={t.llmFastChain}
        value={form.fastChain}
        onChange={(next) => patch({ fastChain: next })}
        hint={t.llmFastChainHint}
        unknownLabel={t.llmUnknownModels}
        unknown={unknownIn(form.fastChain)}
        benched={benched}
      />
      <ChainField
        label={t.llmVisionChain}
        value={form.visionChain}
        onChange={(next) => patch({ visionChain: next })}
        hint={t.llmVisionChainHint}
        unknownLabel={t.llmUnknownModels}
        unknown={unknownIn(form.visionChain)}
        benched={benched}
      />
      <button className="chip" onClick={restoreDefaults} disabled={!!busy}>{t.llmRestoreDefaults}</button>

      <div className="section-title">{t.llmModels}</div>
      <p className="sheet-hint">{t.llmModelsHint}</p>
      <datalist id="llm-model-options">
        {(catalogue?.models ?? []).map((id) => <option key={id} value={id} />)}
      </datalist>
      {form.models.map((model, index) => (
        <div className="llm-model-row" key={`${model.id}-${index}`}>
          <input
            className="llm-model-id"
            list="llm-model-options"
            value={model.id}
            onChange={(e) => patchModel(index, { id: e.target.value })}
            placeholder={t.llmModelId}
            aria-label={t.llmModelId}
            spellCheck={false}
            autoComplete="off"
          />
          <button className="chip llm-model-test" onClick={() => probe([model.id.trim()])} disabled={!!busy || !model.id.trim()}>{t.llmTest}</button>
          <button
            className="icon-btn ghost llm-model-remove"
            aria-label={t.remove}
            title={t.remove}
            onClick={() => patch({ models: form.models.filter((_m, i) => i !== index) })}
          >
            ×
          </button>
          <input
            className="llm-model-url"
            value={model.baseUrl}
            onChange={(e) => patchModel(index, { baseUrl: e.target.value })}
            placeholder={t.llmEndpoint}
            aria-label={t.llmEndpoint}
            spellCheck={false}
          />
          <input
            className="llm-model-key"
            type="password"
            value={model.apiKey}
            onChange={(e) => patchModel(index, { apiKey: e.target.value })}
            placeholder={model.hasKey ? t.llmKeySet : t.llmKey}
            aria-label={t.llmKey}
            autoComplete="new-password"
          />
          {known && model.id.trim() && !model.id.trim().includes('*') && !known.has(model.id.trim()) && !model.baseUrl.trim() ? (
            <span className="llm-model-missing">{t.llmNotServed}</span>
          ) : null}
        </div>
      ))}
      <button className="chip" onClick={() => patch({ models: [...form.models, { id: '', baseUrl: '', apiKey: '', hasKey: false }] })}>
        + {t.llmAddModel}
      </button>

      <div className="section-title">{t.llmBlacklist}</div>
      {blacklist.length === 0 ? (
        <p className="sheet-hint">{t.llmBlacklistEmpty}</p>
      ) : (
        <div className="llm-blacklist">
          {blacklist.map(([id, health]) => (
            <div className="llm-blacklist-row" key={id}>
              <span className="mono llm-blacklist-id">{id}</span>
              <span className={`llm-blacklist-state${secondsLeft(health.blacklistedUntil) ? ' benched' : ''}`}>
                {secondsLeft(health.blacklistedUntil) ? `${t.llmBenchedFor} ${secondsLeft(health.blacklistedUntil)}s` : t.llmHealthy}
              </span>
              <span className="mono">{health.failures} {t.llmFailures}</span>
              {health.reason ? <span className="llm-blacklist-reason">{health.reason}</span> : null}
            </div>
          ))}
        </div>
      )}

      <div className="section-title">{t.llmHeaders}</div>
      <div className="llm-fixed-header">
        <code>Cache-Control: cache</code>
        <span>{t.llmRequiredHeader}</span>
      </div>
      {form.headers.map((header, index) => (
        <div className="llm-header-row" key={`${header.name}-${index}`}>
          <input value={header.name} onChange={(e) => patchHeader(index, { name: e.target.value })} placeholder="Header" aria-label="Header" spellCheck={false} />
          <input value={header.value} onChange={(e) => patchHeader(index, { value: e.target.value })} placeholder="value" aria-label="value" spellCheck={false} />
          <button
            className="icon-btn ghost"
            aria-label={t.remove}
            title={t.remove}
            onClick={() => patch({ headers: form.headers.filter((_h, i) => i !== index) })}
          >
            ×
          </button>
        </div>
      ))}
      <button className="chip" onClick={() => patch({ headers: [...form.headers, { name: '', value: '' }] })}>
        + {t.llmAddHeader}
      </button>

      <div className="llm-actions">
        <button className="wide-btn" onClick={save} disabled={!!busy}>{t.llmSave}</button>
        <button className="chip" onClick={load} disabled={!!busy}>{t.llmReload}</button>
        <button className="chip" onClick={() => probe()} disabled={!!busy}>{t.llmProbeAll}</button>
        <button className="chip" onClick={loadCatalogue} disabled={!!busy}>{t.llmCatalogueRefresh}</button>
        <button
          className="chip"
          disabled={!!busy}
          onClick={() => { setBusy('reset'); api.llm.resetHealth().then(absorb).catch((err: Error) => setError(err.message)).finally(() => setBusy(null)); }}
        >
          {t.llmResetHealth}
        </button>
      </div>
      <p className="sheet-hint">{t.llmProbeHint}</p>
      {error ? <p className="sheet-cause">{error}</p> : null}
      {notice ? <p className="sheet-hint">{notice}</p> : null}

      <div className="section-title">
        {t.llmCatalogue}
        <button className="chip" onClick={() => setShowCatalogue((open) => !open)} aria-expanded={showCatalogue}>
          {showCatalogue ? t.llmCatalogueHide : t.llmCatalogueShow}
        </button>
      </div>
      {catalogue ? (
        catalogue.error && !catalogue.models.length ? (
          <p className="sheet-cause">{t.llmCatalogueError}: {catalogue.error}</p>
        ) : (
          <>
            <p className="sheet-hint mono">
              {t.llmSource} {catalogue.source} — {catalogue.models.length} {t.llmModelsAvailable}
              {` · ${catalogue.chat.length} ${t.llmChatModels}`}
              {` · ${catalogue.vision.length} ${t.llmVisionModels}`}
            </p>
            {showCatalogue ? (
              <div className="llm-catalogue">
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={t.llmFilter}
                  aria-label={t.llmFilter}
                  spellCheck={false}
                />
                <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label={t.llmCataloguePick}>
                  <option value="">{t.llmCataloguePick} ({catalogueIds.length})</option>
                  {catalogueIds.map((id) => (
                    <option key={id} value={id}>
                      {id}{catalogue.vision.includes(id) ? ` · ${t.llmVisionModels}` : ''}
                    </option>
                  ))}
                </select>
                <button className="chip" onClick={() => addToChain('primary')} disabled={!pick}>{t.llmAddPrimary}</button>
                <button className="chip" onClick={() => addToChain('fast')} disabled={!pick}>{t.llmAddFast}</button>
                <button className="chip" onClick={() => addToChain('vision')} disabled={!pick}>{t.llmAddVision}</button>
              </div>
            ) : null}
          </>
        )
      ) : null}

      {probes ? (
        <div className="llm-probes">
          {probes.map((result) => (
            <div className={`llm-probe ${result.ok ? 'ok' : 'bad'}`} key={result.model}>
              <span className="llm-probe-model mono">{result.model}</span>
              <span className="llm-probe-latency mono">{result.latencyMs} ms</span>
              <span className="llm-probe-text">{result.ok ? result.answer : `${result.status ?? ''} ${result.error ?? ''}`}</span>
            </div>
          ))}
        </div>
      ) : null}

      <div className="section-title">{t.llmLlogs}</div>
      {logs.length === 0 ? (
        <p className="sheet-empty">{t.llmNoLogs}</p>
      ) : (
        <div className="llm-log">
          {logs.map((entry, index) => (
            <div className="llm-log-row" key={`${entry.at}-${index}`}>
              <span className="mono">{new Date(entry.at).toLocaleTimeString()}</span>
              <span className={`llm-log-kind ${entry.ok ? 'ok' : 'bad'}`}>{entry.chain}</span>
              <span className="mono llm-log-model">{entry.model ?? '—'}</span>
              <span className="mono">{entry.latencyMs} ms</span>
              <span className="llm-log-reason">
                {entry.tried.length > 1 ? <span className="mono llm-log-tried">{t.llmTried}: {entry.tried.join(' → ')} · </span> : null}
                {entry.reason ?? entry.status ?? entry.via}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AdminDrawer({
  lang, frame, world, user, worldAdmin, onSpeed, onReset, onExport, onRename,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  worldAdmin: boolean;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: (seed?: number) => void;
  onExport: () => void;
  onRename: (name: string) => void;
}) {
  const t = dict(lang);
  const [confirm, setConfirm] = useState(false);
  const [seedText, setSeedText] = useState('');
  const [seedBad, setSeedBad] = useState(false);
  const [name, setName] = useState(world?.name ?? '');
  useEffect(() => { setName(world?.name ?? ''); }, [world?.id, world?.name]);
  // Two levels of administration. The owner of this world renames it and resets
  // it; the site administrator keeps the observation tools and the will. The
  // game's own configuration is neither: it belongs to the master alone.
  const full = user?.role === 'admin';
  if (!full && !worldAdmin) {
    return <div className="empty-state"><div className="empty-glyph">⛨</div><p>{t.adminOnly}</p></div>;
  }
  return (
    <>
      {full ? (
        <>
      <div className="panel-block">
        <div className="section-title">{t.speed}</div>
        <div className="admin-speed">
          <button className="chip" onClick={() => onSpeed(world?.speed ?? 1, !world?.paused)}>
            {world?.paused ? t.play : t.pause}
          </button>
          <SpeedMenu
            speed={world?.speed ?? 1}
            paused={!!world?.paused}
            label={t.speed}
            onChange={(s) => onSpeed(s, false)}
          />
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
        </>
      ) : null}

      {/* The gateway is the game's own configuration: only the master admin sees
          it, and the API refuses everybody else. A world's administrator keeps
          the controls of that world — its name, its reset. */}
      {user?.master ? <LlmPanel lang={lang} /> : null}

      <div className="panel-block">
        <div className="section-title">{t.renameWorld}</div>
        <div className="llm-header-row">
          <input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            aria-label={t.renameWorld}
            placeholder={t.worldName}
          />
          <button
            className="chip"
            onClick={() => onRename(name.trim())}
            disabled={!name.trim() || name.trim() === world?.name}
          >
            {t.rename}
          </button>
        </div>
      </div>

      {full ? (
        <>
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
      </div>
        </>
      ) : null}

      <div className="panel-block">
        <div className="section-title danger-title">{t.resetWorld}</div>
        {confirm ? (
          <div className="confirm-box">
            <p>{t.resetWarning}</p>
            {/* A reset is a new world, so it may be asked for by its seed. An
                empty field is the normal case: the server draws one and the
                confirmation names it, so a reset is never anonymous. */}
            <label className="seed-field">
              <span>{t.resetSeed}</span>
              <input
                value={seedText}
                inputMode="numeric"
                maxLength={10}
                placeholder={world ? String(world.seed) : ''}
                aria-invalid={seedBad}
                onChange={(e) => { setSeedText(e.target.value); setSeedBad(false); }}
              />
            </label>
            <p className="sheet-hint">{seedBad ? t.resetSeedInvalid : t.resetSeedHint}</p>
            <div className="confirm-actions">
              <button
                className="danger-btn"
                onClick={() => {
                  const raw = seedText.trim();
                  if (!raw) { setConfirm(false); onReset(); return; }
                  if (!/^\d+$/.test(raw) || Number(raw) > 0xffffffff) { setSeedBad(true); return; }
                  setConfirm(false);
                  onReset(Number(raw));
                }}
              >
                {t.confirmReset}
              </button>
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


