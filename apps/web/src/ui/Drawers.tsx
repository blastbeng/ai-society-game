import { useEffect, useMemo, useState } from 'react';
import {
  BIOME_LIST, COHORT, WORLD, weatherCategory, windCompass, worldTime,
} from '@ais/world';
import type {
  BodyView, CampView, ChronicleEvent, ClimateHistoryView, CohortView, CollectiveView, ConceptView, EraHistoryView, FrameInfo,
  PeoplesView, PublicWorld, SessionUser, StructureView,
  WorldState,
} from '../types';
import { eraLabel } from './era';
import { peopleHoldingsLine, peopleName, peoplesHeadline } from './peoples';
import { api } from '../api';
import { BodySheetLive, actionLabel, causeLabel } from './BodySheet';
import { TechniqueCard } from './Technique';
import { biomeLabel, dict, type Lang } from '../i18n';
import { HUMAN_HEIGHT_PX, ZOOM_LEVELS } from '../render/iso';
import { WeatherIcon, weatherKey } from './WeatherIcon';
import { ChevronIcon, CloseIcon, TalkIcon } from './Icons';
import { describeEvent, kindLabel, type NameOf } from './chronicle';
import { hasMorePages, recordTotal, type ChronPage } from './chroniclepages';
import {
  appendWillPage, flattenWill, hasMoreWillPages, mergeWillHead, oldestWillSeq, type WillPage,
} from './willpages';
import { LinkedText, PlaceLink } from './links';
import { SpeedMenu } from './SpeedMenu';
import { ErrorBoundary } from './ErrorBoundary';

export type DrawerKind = 'world' | 'chronicle' | 'codex' | 'inhabitants' | 'admin' | null;

interface Common {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  user: SessionUser | null;
  /** The one policy the band shares: how far it has learned and what it read. */
  policy: WorldState['policy'];
  /**
   * The bodies still breathing, from the authoritative state. The World drawer
   * needs it for one thing: a note that says "there are no people" must not be
   * on the screen of a world that has them.
   */
  population: number;
  /** The masses of matter the band has raised, as the state holds them. */
  structures: StructureView[];
  /** The distant cohorts open now, and how many have closed (S7, issue #13). */
  cohorts: CohortView[];
  cohortsClosed: number;
  onClose: () => void;
}

export function Drawer({
  kind, onClose, lang, frame, world, user, policy, population, structures, cohorts, cohortsClosed, chronicle, chroniclePages, chronicleFilter, chronicleLoading, onChronicleFilter, onLoadChronicleOlder,
  bodies, codex, collectives, places, selectedId, followingId,
  onSpeed, onReset, onExport, onSelect, onFollow, onRename, worldAdmin, onTalk, talkingId, onOpenLlm,
  onLocate,
}: Common & {
  kind: Exclude<DrawerKind, null>;
  /** The rows on screen, newest first — the pages below, flattened. */
  chronicle: ChronicleEvent[];
  /** The pages the reader has asked for, the live head first (see `chroniclepages.ts`). */
  chroniclePages: ChronPage[];
  /** The kind the reader is asking about — a filter is part of the page, so it is a question for the record. */
  chronicleFilter: string;
  onChronicleFilter: (kind: string) => void;
  /** The next page of the same question, older than everything on screen. */
  onLoadChronicleOlder: () => void;
  /** True while a page is on its way: the control that asks for one is busy. */
  chronicleLoading: boolean;
  bodies: BodyView[];
  codex: ConceptView[];
  collectives: CollectiveView[];
  /** The places the band has held, in the order it took them (S6). */
  places: CampView[];
  selectedId: string | null;
  followingId: string | null;
  onSpeed: (speed: number, paused: boolean) => void;
  onReset: (seed?: number) => void;
  onExport: () => void;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
  onRename: (name: string) => void;
  worldAdmin: boolean;
  /** Words and matter open in their own window, on this body. */
  onTalk: (bodyId: string) => void;
  /** The body the chat window is already open on, if any. */
  talkingId: string | null;
  /** The gateway is deployment configuration: it opens in its own window. */
  onOpenLlm: () => void;
  /**
   * Take the camera to a place, in tiles. Every record the world writes down
   * somewhere is a door onto the map: the chronicle and the Codex both use it,
   * and a new drawer that shows a place uses the same one.
   */
  onLocate: (place: { x: number; y: number }) => void;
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
        {kind === 'world' && (
          <WorldDrawer lang={lang} frame={frame} world={world} policy={policy} population={population} structures={structures} cohorts={cohorts} cohortsClosed={cohortsClosed} />
        )}
        {kind === 'chronicle' && (
          <ChronicleDrawer
            lang={lang}
            events={chronicle}
            pages={chroniclePages}
            filter={chronicleFilter}
            onFilter={onChronicleFilter}
            onLoadOlder={onLoadChronicleOlder}
            loading={chronicleLoading}
            /* The chronicle says the names the world gave, not the ids the
               engine wrote: an event recorded before somebody was named shows
               `someone unnamed` and the sheet is where the name appears. */
            names={(id) => bodies.find((b) => b.id === id)?.name ?? null}
            onSelect={onSelect}
            onLocate={onLocate}
          />
        )}
        {kind === 'codex' && (
          <CodexDrawer
            lang={lang}
            codex={codex}
            collectives={collectives}
            places={places}
            names={(id) => bodies.find((b) => b.id === id)?.name ?? null}
            onSelect={onSelect}
            onLocate={onLocate}
          />
        )}
        {kind === 'inhabitants' && (
          <InhabitantsDrawer
            lang={lang}
            bodies={bodies}
            selectedId={selectedId}
            followingId={followingId}
            onSelect={onSelect}
            onFollow={onFollow}
            onTalk={onTalk}
            talkingId={talkingId}
            onLocate={onLocate}
          />
        )}
        {kind === 'admin' && (
          <AdminDrawer lang={lang} frame={frame} world={world} user={user} worldAdmin={worldAdmin} onSpeed={onSpeed} onReset={onReset} onExport={onExport} onRename={onRename} onOpenLlm={onOpenLlm} />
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

function WorldDrawer({
  lang, frame, world, policy, population, structures, cohorts, cohortsClosed,
}: {
  lang: Lang;
  frame: FrameInfo | null;
  world: PublicWorld | null;
  policy: WorldState['policy'];
  population: number;
  structures: StructureView[];
  cohorts: CohortView[];
  cohortsClosed: number;
}) {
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
            {frame?.clock ? <span className="climate-date">{`${t.year} ${frame.clock.year} · ${t.today} ${frame.clock.dayOfYear}`}</span> : null}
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

      <EraPanel key={`era-${world?.seed ?? 0}`} lang={lang} />
      <ClimateHistoryPanel key={world?.seed ?? 0} lang={lang} />
      <PeoplesPanel key={`peoples-${world?.seed ?? 0}`} lang={lang} />

      {/* The distant cohorts (S7, issue #13): the people of a ground far from
          the place the world's life is centred on, lived at the cohort clock.
          Granularity, not existence — every person of a cohort is still a
          person of the world, and the panel grades nobody and asks nothing. */}
      <div className="panel-block">
        <div className="section-title">{t.cohortsPanel}</div>
        <p className="sheet-hint">{t.cohortsHint}</p>
        <div className="stat-grid two">
          <Stat label={t.cohortsOpen} value={String(cohorts.length)} />
          <Stat label={t.cohortsPeople} value={String(cohorts.reduce((sum, c) => sum + c.people, 0))} />
          <Stat label={t.cohortsClosed} value={String(cohortsClosed)} />
          <Stat label={t.cohortsSlice} value={`${COHORT.SLICE_MINUTES} min`} />
        </div>
        {cohorts.length === 0 ? <p className="sheet-hint">{t.cohortsEmpty}</p> : null}
        {cohorts.map((c) => (
          <div key={c.id} className="note-block">
            <div className="note-mark">{t.cohortsOne}</div>
            <p>{`${c.people} · ${t.eraSpan} ${c.sinceClock} → ${c.clock}`}</p>
          </div>
        ))}
      </div>

      {/* The hand does not act from here. Everything that touches the world is
          asked of the thing it points at, on the map: this is where the player
          is told so, once, in the place they went looking for it. */}
      <div className="note-block acts-note">
        <div className="note-mark">{t.actsMark}</div>
        <p>{t.worldActsHint}</p>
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

      {/* Matter the band has raised: the world's own quantities — how many heaps,
          how much earth moved, how high the tallest stands. It says nothing about
          *what* they are, because the engine has no word for one and the world
          names its own ideas in the Codex. */}
      {structures.length > 0 && (
        <div className="panel-block">
          <div className="section-title">{t.matterRaised}</div>
          <div className="stat-grid two">
            <Stat label={t.matterHeaps} value={String(structures.length)} />
            <Stat label={t.matterMass} value={`${Math.round(structures.reduce((sum, s) => sum + s.matterKg, 0))} kg`} />
            <Stat label={t.matterTallest} value={`${Math.max(...structures.map((s) => s.heightM)).toFixed(1)} m`} />
          </div>
        </div>
      )}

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

      {/* The note belongs to a world with nobody in it. A band of eighteen
          walking under a sentence that says there are no people is a screen
          telling a lie about the simulation. */}
      {population === 0 && (
        <div className="note-block">
          <div className="note-mark">t = 0</div>
          <p>{t.nakedPlanet}</p>
        </div>
      )}

      {/* The shared mind of the band: one policy, learned from the same experiences. */}
      <MindPanel lang={lang} policy={policy} />
    </>
  );
}

/**
 * The world's own eras (S7, issue #13): a new era opens the first minute a new
 * generation is born, and its label is composed of the counts the world itself
 * recorded inside it — lives, ideas, losses, returns, places, groups. Never a
 * written calendar and never a name the engine chose.
 */
function EraPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [history, setHistory] = useState<EraHistoryView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api.eras()
      .then((h) => { if (alive) setHistory(h); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  const current = history && history.eras.length ? history.eras[history.eras.length - 1] : null;
  const days = current ? Math.max(1, Math.round(current.minutes / WORLD.MINUTES_PER_DAY)) : null;
  return (
    <div className="panel-block">
      <div className="section-title">{t.eraHistory}</div>
      <p className="sheet-hint">{t.eraHistoryHint}</p>
      {failed ? <p className="sheet-hint">{t.eraHistoryUnavailable}</p> : null}
      {current && history ? (
        <>
          <p className="sheet-hint">{eraLabel(current, lang)}</p>
          <div className="stat-grid two">
            <Stat label={t.eraGeneration} value={String(current.label.generation)} />
            <Stat label={t.eraBirths} value={String(current.label.births)} />
            <Stat label={t.eraDeaths} value={String(current.label.deaths)} />
            <Stat label={t.eraIdeas} value={String(current.label.ideas)} />
            <Stat label={t.eraIdeasLost} value={String(current.label.ideasLost)} />
            <Stat label={t.eraIdeasRediscovered} value={String(current.label.ideasRediscovered)} />
            <Stat label={t.eraPlaces} value={String(current.label.placesFounded)} />
            <Stat label={t.eraPeoples} value={String(current.label.peoplesFounded)} />
            <Stat label={t.eraSpan} value={days !== null ? `${days} ${t.days}` : '—'} />
            <Stat label={t.eraCount} value={String(history.eras.length)} />
          </div>
        </>
      ) : null}
      <button
        className="wide-btn"
        onClick={() => window.open('/api/world/eras?download=1', '_blank', 'noopener')}
      >
        {t.eraExport}
      </button>
    </div>
  );
}

/**
 * The world's climate history (S7, issue #13): what the chronicle recorded of
 * the air — counts of droughts, floods and storms, the range of temperature the
 * samples carried, the strongest rain and wind, the span the record covers —
 * with an export of the same document `/api/world/climate` serves. It is a
 * window on the record, not a forecast and not a task.
 */
function ClimateHistoryPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [history, setHistory] = useState<ClimateHistoryView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api.climateHistory({ limit: 1 })
      .then((h) => { if (alive) setHistory(h); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  const temp = history?.metrics.temperatureC;
  const rain = history?.metrics.precipitationMmH;
  const wind = history?.metrics.windMs;
  const counts: Record<string, number> = history?.counts ?? {};
  const days = history && history.provenance.firstTick !== null
    ? Math.max(1, Math.round(history.provenance.minutes / WORLD.MINUTES_PER_DAY))
    : null;
  return (
    <div className="panel-block">
      <div className="section-title">{t.climateHistory}</div>
      <p className="sheet-hint">{t.climateHistoryHint}</p>
      {failed ? <p className="sheet-hint">{t.climateHistoryUnavailable}</p> : null}
      {history ? (
        <>
          <div className="stat-grid two">
            <Stat label={t.climateDroughts} value={String(counts.drought ?? 0)} />
            <Stat label={t.climateFloods} value={String(counts.flood ?? 0)} />
            <Stat label={t.climateStorms} value={String(counts.storm ?? 0)} />
            <Stat label={t.climateFrost} value={String(counts.frost ?? 0)} />
            <Stat label={t.climateHeat} value={String(counts.heat ?? 0)} />
            <Stat label={t.climateEvents} value={String(history.total)} />
            <Stat
              label={t.climateTempRange}
              value={temp && temp.min !== null && temp.max !== null ? `${temp.min.toFixed(1)}–${temp.max.toFixed(1)} °C` : '—'}
            />
            <Stat label={t.climateMaxPrecip} value={rain && rain.max !== null ? `${rain.max.toFixed(1)} mm/h` : '—'} />
            <Stat label={t.climateMaxWind} value={wind && wind.max !== null ? `${wind.max.toFixed(1)} m/s` : '—'} />
            <Stat label={t.climateSpan} value={days !== null ? `${days} ${t.days}` : '—'} />
          </div>
          {history.total === 0 ? <p className="sheet-hint">{t.climateHistoryEmpty}</p> : null}
        </>
      ) : null}
      <button
        className="wide-btn"
        onClick={() => window.open('/api/world/climate?download=1', '_blank', 'noopener')}
      >
        {t.climateExport}
      </button>
    </div>
  );
}

/**
 * The groups of living people and what each holds (S7, issue #13): the words
 * it says, the ideas it holds, the places it goes back to, the grounds it keeps
 * and what it raised, read off the state by `/api/world/peoples`. A name shown
 * here is the word the world's own lexicons gave the group, or its position in
 * the list when nobody named it yet; the panel grades nobody and asks nothing.
 */
function PeoplesPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [view, setView] = useState<PeoplesView | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    api.peoples()
      .then((v) => { if (alive) setView(v); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);
  return (
    <div className="panel-block">
      <div className="section-title">{t.peoplesPanel}</div>
      <p className="sheet-hint">{t.peoplesHint}</p>
      {failed ? <p className="sheet-hint">{t.peoplesUnavailable}</p> : null}
      {view ? (
        <>
          <p className="sheet-hint">{peoplesHeadline(view, lang)}</p>
          {view.peoples.map((profile, index) => (
            <div className="people-row" key={profile.id}>
              <div className="people-name">{peopleName(profile, index, lang)}</div>
              <div className="sheet-hint">{peopleHoldingsLine(profile, lang)}</div>
            </div>
          ))}
          {view.openPeoples === 0 ? <p className="sheet-hint">{t.peoplesEmpty}</p> : null}
        </>
      ) : null}
      <button
        className="wide-btn"
        onClick={() => window.open('/api/world/peoples?download=1', '_blank', 'noopener')}
      >
        {t.peoplesExport}
      </button>
    </div>
  );
}

/**
 * The shared mind of the band: the one policy the world shares, how many steps
 * it has taken, what it has read, what it has learned from. This is a window on
 * the world's own learning, not a task or a score.
 */
function MindPanel({ lang, policy }: { lang: Lang; policy: WorldState['policy'] }) {
  const t = dict(lang);
  const p = policy;
  const batch = p?.batch;
  return (
    <div className="panel-block">
      <div className="section-title">{t.sharedMind}</div>
      <p className="sheet-hint">{t.sharedMindHint}</p>
      <div className="stat-grid two mono">
        <Stat label={t.steps} value={String(p?.steps ?? 0)} />
        <Stat label={t.samples} value={String(p?.samples ?? 0)} />
        <Stat label={t.advantage} value={p ? p.advantage.toFixed(3) : '—'} />
        <Stat label={t.acts} value={String(p?.acts ?? 0)} />
      </div>
      {p?.hash ? <p className="sheet-hint mono">{t.hash}: {p.hash.slice(0, 16)}…</p> : null}
      {p?.trainedAt != null ? <p className="sheet-hint mono">{t.trainedAt}: #{Math.round(p.trainedAt)}</p> : null}
      {batch ? (
        <p className="sheet-hint mono">
          {t.by}: {batch.by === 'reflex' ? t.reflex : batch.by} · {t.picks}: {batch.picks} · {t.readAt}: {batch.readAt != null ? `#${Math.round(batch.readAt)}` : '—'}
        </p>
      ) : null}
      {batch?.because ? <p className="sheet-hint">{t.because}: {batch.because}</p> : null}
      <p className="sheet-hint mono">{t.coverage}: {p ? `${Math.round((p.coverage ?? 0) * 100)}%` : '—'}</p>
    </div>
  );
}


function ChronicleDrawer({
  lang, events, pages, filter, onFilter, onLoadOlder, loading, names, onSelect, onLocate,
}: {
  lang: Lang;
  events: ChronicleEvent[];
  pages: ChronPage[];
  filter: string;
  onFilter: (kind: string) => void;
  onLoadOlder: () => void;
  loading: boolean;
  names: NameOf;
  onSelect: (id: string | null) => void;
  onLocate: (place: { x: number; y: number }) => void;
}) {
  const t = dict(lang);
  // The filter is a question for the record, not for what happens to be on
  // screen: a reader who asks for the fires wants every fire the world wrote,
  // page after page, back to the first one. The choices are the kinds the pages
  // so far have carried — a kind that lives deeper joins the list when a page
  // reaches it — and the count beside the list is the record's own length.
  const kinds = [...new Set(pages.flatMap((p) => p.events.map((e) => e.kind)))];
  if (filter !== 'all' && !kinds.includes(filter)) kinds.unshift(filter);
  const total = recordTotal(pages);
  const hasMore = hasMorePages(pages);
  const shown = events.filter((e) => filter === 'all' || e.kind === filter);
  return (
    <>
      {(events.length > 0 || filter !== 'all') && (
        <div className="filter-row">
          <select value={filter} onChange={(e) => onFilter(e.target.value)} aria-label={t.filter}>
            <option value="all">{t.filter}: {t.allLabel}</option>
            {kinds.map((k) => (
              <option key={k} value={k}>{kindLabel(lang, k)}</option>
            ))}
          </select>
          <span className="count-pill">{t.showing.replace('{shown}', String(shown.length)).replace('{total}', String(total))}</span>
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
            // What happened, in a sentence, and the record underneath it. The
            // chronicle is for a reader: a wall of JSON is not a chronicle.
            const story = describeEvent(lang, e, names);
            // People the record names but the visible sentences do not: they are
            // one press away all the same, because being in the details is not
            // being hidden.
            const sentences = [story.title, ...story.lines].join(' ');
            const onlyInFacts = story.cast.filter((p) => p.name && !sentences.includes(p.name));
            return (
              // `data-id` is the row's own identity from the record: the check that
              // walks the chronicle backwards needs to know which row is which, and
              // it cannot read it out of a sentence that is translated.
              <article className="event" key={e.id} data-id={e.id}>
                <div className="event-dot" data-kind={e.kind} />
                <div className="event-main">
                  <div className="event-kind">{kindLabel(lang, e.kind)}</div>
                  <div className="event-title"><LinkedText text={story.title} cast={story.cast} onPick={(id) => onSelect(id)} /></div>
                  {story.lines.length > 0 && (
                    <div className="event-lines">
                      {story.lines.map((line, i) => (
                        <p key={i}><LinkedText text={line} cast={story.cast} onPick={(id) => onSelect(id)} /></p>
                      ))}
                    </div>
                  )}
                  {(story.place || onlyInFacts.length > 0) && (
                    <div className="event-doors">
                      {story.place ? <PlaceLink lang={lang} place={story.place} onLocate={onLocate} /> : null}
                      {onlyInFacts.map((p) => (
                        <button key={p.id} className="person-chip" onClick={() => onSelect(p.id)}>
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="event-meta">
                    {t.year} {time.year} · {t.today} {time.dayOfYear} · {String(time.hour).padStart(2, '0')}:{String(time.minute).padStart(2, '0')}
                    <span className="severity" title={t.severityHint}>{Math.round(e.severity * 100)}%</span>
                  </div>
                  {story.facts.length > 0 && (
                    <details>
                      <summary>{t.details}</summary>
                      <dl className="event-facts">
                        {story.facts.map((f) => (
                          <div className="fact-row" key={f.key}>
                            <dt>{f.label}</dt>
                            <dd><LinkedText text={f.value} cast={story.cast} onPick={(id) => onSelect(id)} /></dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {hasMore && (
        <div className="chronicle-more">
          <button className="chip" onClick={onLoadOlder} disabled={loading}>{t.loadOlder}</button>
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
function CodexDrawer({
  lang, codex, collectives, places, names, onSelect, onLocate,
}: {
  lang: Lang;
  codex: ConceptView[];
  collectives: CollectiveView[];
  /** The places the band has held, newest first is done here (S6). */
  places: CampView[];
  names: NameOf;
  onSelect: (id: string | null) => void;
  onLocate: (place: { x: number; y: number }) => void;
}) {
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
  const silentSections = [t.institutions];
  return (
    <>
      {codex.length === 0 ? (
        <div className="empty-state compact">
          <div className="empty-glyph">◇</div>
          <p>{t.emptyOntology}</p>
        </div>
      ) : null}
      {/*
        Every branch of the Codex is folded the same way, and every one of them
        starts folded: the drawer is a table of contents until the reader says
        what they came for. Concepts used to be the exception — a bare heading no
        chevron could close — which made the one list with content look like the
        right answer and the four honest empty sections look broken.
      */}
      <details className="codex-section">
        <summary>
          <ChevronIcon width={14} height={14} />
          <span>{t.concepts}</span>
          <span className="count-pill">{codex.length}</span>
        </summary>
        {codex.length === 0 ? (
          <div className="codex-empty">{t.notYet}</div>
        ) : (
          <>
            <ul className="technique-list">
              {codex.map((record) => (
                <TechniqueCard
                  key={record.id}
                  lang={lang}
                  view={record}
                  holders={record.holders}
                  origin={record.origin}
                  names={names}
                  onPick={onSelect}
                  onLocate={onLocate}
                />
              ))}
            </ul>
            <p className="sheet-hint">{t.inventedHint}</p>
          </>
        )}
      </details>
      <details className="codex-section">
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
      <details className="codex-section">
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
      {/* The places the band has held: the ground a group keeps its life on,
          taken at a minute of the world's own calendar and left at another. A
          place has no name until the world gives it one, so the Codex calls it
          what it is — a ground, and the date it was held — and never invents a
          name to fill the list. */}
      <details className="codex-section">
        <summary>
          <ChevronIcon width={14} height={14} />
          <span>{t.places}</span>
          <span className="count-pill">{places.length}</span>
        </summary>
        {places.length === 0 ? (
          <div className="codex-empty">{t.notYet}</div>
        ) : (
          <>
            <ul className="word-list">
              {[...places].reverse().map((place) => {
                // The word is the people's own if they made one; until then the
                // row says the only other true thing of it: where it is.
                const label = place.name?.word?.trim() ? place.name.word : `${place.x}, ${place.y}`;
                const settlement = place.settlement ?? null;
                const footprint = settlement?.footprint ?? [];
                let extent: string | null = null;
                if (footprint.length > 0) {
                  let lo = footprint[0].level;
                  let hi = footprint[0].level;
                  for (const tile of footprint) {
                    if (tile.level < lo) lo = tile.level;
                    if (tile.level > hi) hi = tile.level;
                  }
                  extent = (lo === hi ? t.placeFootprintOne : t.placeFootprint)
                    .replace('{n}', String(footprint.length))
                    .replace('{lo}', String(lo))
                    .replace('{hi}', String(hi));
                }
                const why = settlement
                  ? (settlement.because === 'born' ? t.placeWhyBorn
                    : settlement.because === 'whole' ? t.placeWhyWhole
                      : settlement.because === 'hunger' ? t.placeWhyHunger
                        : settlement.because === 'spent' ? t.placeWhySpent
                          : settlement.because === 'small' ? t.placeWhySmall
                            : settlement.because === 'thin' ? t.placeWhyThin
                              : null)
                  : null;
                const dates = place.untilYear === null
                  ? t.sinceWhen.replace('{y}', String(place.sinceYear)).replace('{d}', String(place.sinceDay))
                  : t.untilWhen.replace('{y}', String(place.untilYear)).replace('{d}', String(place.untilDay ?? place.sinceDay));
                return (
                  <li className="word" key={place.id}>
                    <button
                      className="link-btn word-name"
                      onClick={() => onLocate({ x: place.x, y: place.y })}
                      title={`${t.aHoldGround} — ${t.centre}`}
                    >
                      {label}
                    </button>
                    <span className="word-kind">{place.untilYear === null ? t.held : t.leftBehind}</span>
                    <span className="word-holders">
                      {[dates, extent, why].filter(Boolean).join(' · ')}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="sheet-hint">{t.placesHint}</p>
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
  lang, bodies, selectedId, followingId, onSelect, onFollow, onTalk, talkingId, onLocate,
}: {
  lang: Lang;
  bodies: BodyView[];
  selectedId: string | null;
  followingId: string | null;
  onSelect: (id: string | null) => void;
  onFollow: (id: string | null) => void;
  onTalk: (bodyId: string) => void;
  talkingId: string | null;
  /** Where a record's place is pressed: the map, centred on it. */
  onLocate: (place: { x: number; y: number }) => void;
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
    // The name the world gave is the first thing anybody searches for; the id,
    // the sex and what the body is doing are the rest of what it can be found by.
    const hay = `${b.name ?? ''} ${b.id} ${b.sex} ${b.action} ${b.ageYears.toFixed(0)}`;
    return hay.toLowerCase().includes(query.trim().toLowerCase());
  });
  const open = bodies.find((b) => b.id === openId) ?? null;
  // The name the world gave, or a person it has not named yet: the list says who
  // somebody is talking *to*, and it never prints an engine key where a name goes.
  const nameOf = (id: string): string => bodies.find((b) => b.id === id)?.name ?? t.unnamedPerson;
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
                      <span className={b.name ? 'body-name' : 'body-name unnamed'}>{b.name ?? t.unnamedPerson}</span>
                      {' · '}
                      {b.sex === 'female' ? t.female : t.male} · {Math.floor(b.ageYears)} {t.years} · {life}
                      {b.pregnancyDays != null ? ` · ${t.pregnancy}` : ''}
                    </span>
                    <span className="body-line-2">
                      {!b.alive
                        ? `${t.deadNow}: ${causeLabel(lang, b.cause)}`
                        : b.talkWith
                          ? `${t.actionTalk} · ${nameOf(b.talkWith)}`
                          : b.mournsFor
                            ? `${t.actionMourn} · ${nameOf(b.mournsFor)}`
                            // A meal being carried has a person at the end of it
                            // (S4, session 115): the row says who, if the world
                            // has a name for them.
                            : b.shareOf
                              ? `${t.actionShare} · ${nameOf(b.shareOf)}`
                              : actionLabel(lang, b.action)}
                      {' · '}
                      {b.water < 0.3 ? `${t.bodyWater} ${Math.round(b.water * 100)}%` : `${Math.round(b.energy * 100)}%`}
                    </span>
                  </span>
                  {/* The list says the name the world gave, and nothing else: a
                      key of the engine standing where a name would go read as a
                      person called `#13`. The id is still the row's key and is
                      still what search is asked for; it is not a thing to read. */}
                </button>
                {b.alive ? (
                  <button
                    className={`icon-btn ghost ${b.id === talkingId ? 'active' : ''}`}
                    title={t.talk}
                    aria-label={`${t.talk} ${b.name ?? t.unnamedPerson}`}
                    onClick={() => onTalk(b.id)}
                  >
                    <TalkIcon width={16} height={16} />
                  </button>
                ) : null}
                <button
                  className={`icon-btn ghost ${b.id === followingId ? 'active' : ''}`}
                  title={t.follow}
                  aria-label={`${t.follow} ${b.name ?? t.unnamedPerson}`}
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
        <BodySheetLive
          lang={lang}
          body={open}
          following={open.id === followingId}
          talking={open.id === talkingId}
          onFollow={() => onFollow(open.id === followingId ? null : open.id)}
          onClose={() => setOpenId(null)}
          onTalk={open.alive ? () => onTalk(open.id) : undefined}
          names={(id) => bodies.find((b) => b.id === id)?.name ?? null}
          bodies={bodies}
          onPick={onSelect}
          onLocate={onLocate}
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
  /** The entry's index in the world's journal: its identity in the record. */
  seq: number;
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
  /** The page this answer is: the record's length, the cursor, the live window. */
  page: { total: number; hasMore: boolean; cursor: number | null; limit: number; inMemory: number };
}

/**
 * The will of the world, as the administrator sees it: whether the engine is
 * allowed to ask, what it asked, what the bodies were ordered to do, and why an
 * answer was refused. No goal is written here — an order is a primitive action
 * of the body layer, never a task.
 *
 * The journal is a record, not a window: the panel walks it page by page with
 * the cursor (see `willpages.ts`), so the first deliberations a world ever used
 * stay reachable after thousands of entries — even though the runtime keeps only
 * the tail of the table in memory (`WORLD.JOURNAL_TAIL_ENTRIES`).
 */
function WillPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [status, setStatus] = useState<WillPayload['status'] | null>(null);
  const [pages, setPages] = useState<Array<WillPage<WillEntry>>>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const pageOf = (payload: WillPayload): WillPage<WillEntry> => ({
    rows: payload.entries ?? [],
    total: payload.page?.total ?? (payload.entries ?? []).length,
    hasMore: payload.page?.hasMore ?? false,
  });
  const ask = (url: string, merge: (prev: Array<WillPage<WillEntry>>, page: WillPage<WillEntry>) => Array<WillPage<WillEntry>>): void => {
    setLoading(true);
    fetch(url, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: WillPayload) => {
        setStatus(data.status ?? null);
        setPages((prev) => merge(prev, pageOf(data)));
        setProblem(null);
      })
      .catch((err: Error) => setProblem(err.message))
      .finally(() => setLoading(false));
  };
  const load = (): void => ask('/api/admin/will', mergeWillHead);
  const loadOlder = (): void => {
    const before = oldestWillSeq(pages);
    if (before === null) return;
    ask(`/api/admin/will?before=${before}`, appendWillPage);
  };
  useEffect(() => { load(); }, []);
  const entries = flattenWill(pages);
  return (
    <div className="panel-block">
      <div className="section-title">{t.will}</div>
      {status ? (
        <>
          <p className="sheet-hint">{status.enabled ? t.willOn : t.willOff}</p>
          <div className="stat-grid two mono">
            <Stat label={t.willAsked} value={String(status.asked ?? 0)} />
            <Stat label={t.willAccepted} value={String(status.accepted ?? 0)} />
            <Stat label={t.willRefused} value={String(status.refused ?? 0)} />
            <Stat label={t.willJournal} value={String(status.journal ?? 0)} />
          </div>
          {(status.llm?.chain ?? []).length ? (
            <p className="sheet-hint mono">{t.willChain}: {(status.llm?.chain ?? []).map((g) => g.join(' | ')).join(' → ')}</p>
          ) : null}
          {status.lastError ? <p className="sheet-cause">{t.willLastError}: {status.lastError}</p> : null}
          <div className="section-title">{t.willLast}</div>
          {entries.length === 0 ? (
            <p className="sheet-empty">{t.willEmpty}</p>
          ) : (
            <ul className="aware-list">
              {entries.map((entry) => (
                <li key={entry.seq} className="aware-row">
                  <span className="mono">#{entry.bodyId}</span>
                  <span>{entry.intention ? actionLabel(lang, entry.intention.action) : entry.reason ?? '—'}</span>
                  <span className="mono aware-note">{entry.model}</span>
                  <span className="mono aware-distance">{Math.round(entry.tick)}</span>
                </li>
              ))}
            </ul>
          )}
          {hasMoreWillPages(pages) ? (
            <div className="chronicle-more">
              <button className="chip" onClick={loadOlder} disabled={loading}>{t.loadOlder}</button>
            </div>
          ) : null}
        </>
      ) : problem ? (
        <p className="sheet-cause">{problem}</p>
      ) : null}
      <button className="chip" onClick={load} disabled={loading}>{t.willRefresh}</button>
    </div>
  );
}

/**
 * The optional exit, as a person reads it.
 *
 * It shows one thing the map cannot: whether the channel that would tell the
 * keeper of this world that its durable copy is failing is **on**, whether the
 * gateway is answering, and what became of the warnings already raised. It is
 * a diagnostic, not a task: nothing here asks anything of the player.
 */
interface GatewayPayload {
  mcp?: {
    enabled?: boolean;
    state?: string;
    calls?: number;
    answered?: number;
    refused?: number;
    cacheHits?: number;
    lastError?: string | null;
    url?: string;
  };
  alerts?: { queued?: number; sent?: number; failed?: number; lastError?: string | null } | null;
}

function GatewayPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [status, setStatus] = useState<GatewayPayload | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = (): void => {
    setLoading(true);
    fetch('/api/status', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: GatewayPayload) => {
        setStatus(data);
        setProblem(null);
      })
      .catch((err: Error) => setProblem(err.message))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []);
  const mcp = status?.mcp;
  const alerts = status?.alerts ?? null;
  return (
    <div className="panel-block">
      <div className="section-title">{t.gateway}</div>
      {mcp ? (
        <>
          <p className="sheet-hint">{mcp.enabled ? t.gatewayOn : t.gatewayOff}</p>
          {mcp.enabled ? (
            <>
              {mcp.url ? <p className="sheet-hint mono">{mcp.url}</p> : null}
              <div className="stat-grid two mono">
                <Stat label={t.gatewayState} value={mcp.state ?? '—'} />
                <Stat label={t.gatewayCalls} value={String(mcp.calls ?? 0)} />
                <Stat label={t.gatewayAnswered} value={String(mcp.answered ?? 0)} />
                <Stat label={t.gatewayRefused} value={String(mcp.refused ?? 0)} />
                <Stat label={t.gatewayCache} value={String(mcp.cacheHits ?? 0)} />
              </div>
              {mcp.lastError ? <p className="sheet-cause">{t.willLastError}: {mcp.lastError}</p> : null}
              <div className="section-title">{t.gatewayAlerts}</div>
              {alerts ? (
                <div className="stat-grid two mono">
                  <Stat label={t.alertsSent} value={String(alerts.sent ?? 0)} />
                  <Stat label={t.alertsFailed} value={String(alerts.failed ?? 0)} />
                  <Stat label={t.alertsQueued} value={String(alerts.queued ?? 0)} />
                </div>
              ) : <p className="sheet-empty">{t.gatewayAlertsNone}</p>}
              {alerts?.lastError ? <p className="sheet-cause">{t.willLastError}: {alerts.lastError}</p> : null}
            </>
          ) : null}
        </>
      ) : problem ? (
        <p className="sheet-cause">{problem}</p>
      ) : null}
      <button className="chip" onClick={load} disabled={loading}>{t.willRefresh}</button>
    </div>
  );
}


/** An account of this world that the world did not create: the server's report. */
interface DebrisAccountView {
  id: string;
  email: string;
  displayName: string;
  role: string;
  createdAt: number;
  reasons: Array<'created-at-zero' | 'reserved-address'>;
}

/**
 * The accounts this world did not create.
 *
 * The world makes accounts through two doors, both of which write a timestamp: a
 * row without one, or one addressed somewhere no message can reach, was written
 * around them — by a harness, a fixture, a migration. One was found in the live
 * database on 2026-12-15 and nothing in the product would ever have said so; the
 * report is here, in Diagnostics, where the other facts about the state live.
 *
 * It renders **nothing** when the world is clean: "no debris" is not information,
 * and this panel is not a task list. Nothing is deleted from here — the rows are
 * the deployment's, and removing them is a hand's work with a `select` and a
 * `delete`, as `docs/operations.md` says.
 */
function DebrisPanel({ lang }: { lang: Lang }) {
  const t = dict(lang);
  const [accounts, setAccounts] = useState<DebrisAccountView[]>([]);
  useEffect(() => {
    let live = true;
    fetch('/api/admin/debris', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { accounts?: DebrisAccountView[] }) => { if (live) setAccounts(data.accounts ?? []); })
      // A report that cannot be read is silent: the panel is a diagnostic and the
      // world is still the world, so it must not put an error where the state goes.
      .catch(() => { /* nothing to say */ });
    return () => { live = false; };
  }, []);
  if (accounts.length === 0) return null;
  return (
    <div className="panel-block">
      <div className="section-title">{t.debris}</div>
      <p className="sheet-hint">{t.debrisHint}</p>
      <ul className="debris-list mono">
        {accounts.map((account) => (
          <li key={account.id}>
            <span className="debris-id">{account.id}</span> {account.email} — {account.reasons
              .map((reason) => (reason === 'created-at-zero' ? t.debrisCreatedAtZero : t.debrisReservedAddress))
              .join(', ')}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AdminDrawer({
  lang, frame, world, user, worldAdmin, onSpeed, onReset, onExport, onRename, onOpenLlm,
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
  onOpenLlm: () => void;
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
          {/* Measured, then allowed: 12 / 30 is a machine that cannot keep up,
              30 / 30 is the frame rate the player asked for. */}
          <Stat
            label={t.fps}
            value={frame ? `${frame.fps} / ${Number.isFinite(frame.cap) ? frame.cap : '∞'}` : '—'}
          />
          <Stat label={t.renderer} value={frame ? frame.renderer : '—'} />
          <Stat label={t.zoom} value={frame ? `${frame.zoom}×` : '—'} />
          <Stat label={t.humanScale} value={frame ? `${Math.round(frame.humanPx)} px` : '—'} />
        </div>
      </div>

      <DebrisPanel lang={lang} />
      <WillPanel lang={lang} />
      <GatewayPanel lang={lang} />
        </>
      ) : null}

      {/* The gateway is the game's own configuration: only the master admin sees
          it, and the API refuses everybody else. It is not a section of this
          drawer any more — it is a window of its own, because it configures the
          engine, not the world. */}
      {user?.master ? (
        <div className="panel-block">
          <div className="section-title">{t.llmTitle}</div>
          <p className="sheet-hint">{t.llmOpenHint}</p>
          <button className="wide-btn" onClick={onOpenLlm}>{t.llmOpen}</button>
        </div>
      ) : null}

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
        <div className="section-title">{t.paramsScale}</div>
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


