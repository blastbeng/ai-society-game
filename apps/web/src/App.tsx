import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { TALK, findSpawn, type BiomeId, type SpawnPoint } from '@ais/world';
import { api, hashSeed } from './api';
import type {
  BodyView, CampView, CohortView, CollectiveView, ConceptView, FireView, ForcingView, GiftView,
  FaunaMarkView, OrderView, PickMarkView, PublicWorld, Session, ShiftView, StructureView, TalkView, WorldState,
} from './types';
import type { FrameInfo, GroundPreview, PaintStroke } from './render/world';
import { appendStrokeSample } from './ui/stroke';
import { appendPage, flattenPages, hasMorePages, mergeHead, oldestId, type ChronPage } from './ui/chroniclepages';
import { GroundEditor } from './ui/GroundEditor';
import type { WorldEngine } from './render/world';
import type { WorldHit } from './render/hit';
import { MapCanvas } from './ui/MapCanvas';
import { WorldMenu } from './ui/WorldMenu';
import { TopBar } from './ui/TopBar';
import { Drawer, type DrawerKind } from './ui/Drawers';
import { BodySheetLive } from './ui/BodySheet';
import { NpcChat } from './ui/NpcChat';
import { ExtinctPrompt } from './ui/ExtinctPrompt';
import { LlmSettingsModal } from './ui/LlmSettingsModal';
import { SpeechLayer, type Bubble } from './ui/SpeechLayer';
import { ActionBadges } from './ui/ActionBadges';
import { planTalkBubbles } from './ui/talkBubbles';
import { Compass } from './ui/Compass';
import { Minimap } from './ui/Minimap';
import { Settings, type LayerSettings } from './ui/Settings';
import {
  FPS_DEFAULT, FPS_STORAGE_KEY, fpsValue, parseFps, setGameFps, type FpsChoice,
} from './render/framerate';
import { MOBILE_BREAKPOINT_PX } from './render/iso';
import { Tutorial } from './ui/Tutorial';
import { Login } from './ui/Login';
import {
  AdminIcon, ChronicleIcon, CodexIcon, InhabitantsIcon, LogoMark, MinusIcon, PlusIcon,
  TargetIcon, WorldIcon,
} from './ui/Icons';
import { dict, type Lang } from './i18n';
import './styles.css';

const FALLBACK_SEED = hashSeed('society');

/**
 * Real time between two lines of an exchange, in milliseconds.
 *
 * It is an interface number and nothing else — the world's own cadence is
 * `TALK.CADENCE_MINUTES` and lives in the engine — because what it paces is the
 * *reading*: a line that follows instantly reads as one block of text, and two
 * people answering each other take a breath.
 */
const TALK_LINE_GAP_MS = 2400;

const stored = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const persist = (key: string, value: string): void => {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
};

export default function App() {
  const preview = import.meta.env.DEV && new URLSearchParams(window.location.search).get('preview') === '1';
  const [lang, setLang] = useState<Lang>(() => (stored('ais.lang') === 'it' ? 'it' : 'en'));
  const [world, setWorld] = useState<PublicWorld | null>(null);
  const [serverOk, setServerOk] = useState(true);
  const [authState, setAuthState] = useState<'checking' | 'anonymous' | 'authenticated'>(preview ? 'authenticated' : 'checking');
  const [session, setSession] = useState<Session | null>(null);
  const [frame, setFrame] = useState<FrameInfo | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const [engineLoading, setEngineLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [drawer, setDrawer] = useState<DrawerKind>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** The model gateway is deployment configuration, and it has its own window. */
  const [llmOpen, setLlmOpen] = useState(false);
  /** The body the player is speaking with: words and matter are their own panel. */
  const [talkId, setTalkId] = useState<string | null>(null);
  const [userMenu, setUserMenu] = useState(false);
  const [tutorial, setTutorial] = useState(() => stored('ais.tutorial') !== 'done');
  const [reducedMotion, setReducedMotion] = useState(() => stored('ais.reducedMotion') === '1');
  /**
   * How often the world may be drawn, 30 by default (§`render/framerate.ts`).
   * A remembered value that is not one of the offered rungs is discarded rather
   * than trusted: the default is what a fresh or corrupt preference gets.
   */
  const [fps, setFps] = useState<FpsChoice>(() => parseFps(stored(FPS_STORAGE_KEY)) ?? FPS_DEFAULT);
  const [layers, setLayers] = useState<LayerSettings>({
    weather: true,
    clouds: true,
    shadows: true,
    minimap: true,
    // The badges over the heads, on by default: above all at the zoom levels
    // where a body is a body and its action is not readable from the sprite.
    badges: true,
  });
  // The chronicle is a record read page by page: the live head, refreshed by the
  // poll, and the older pages the player asked for, each a page of the same
  // question (`apps/web/src/ui/chroniclepages.ts`). The rows on screen are the
  // pages, newest first, each one shown once.
  const [chroniclePages, setChroniclePages] = useState<ChronPage[]>([]);
  const [chronicleFilter, setChronicleFilter] = useState('all');
  const [chronicleLoading, setChronicleLoading] = useState(false);
  const chronicle = flattenPages(chroniclePages);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);
  const [simMinutes, setSimMinutes] = useState(0);
  const [mapVersion, setMapVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [bodies, setBodies] = useState<BodyView[]>([]);
  /** The bodies of the last frame, for the callbacks that must not re-subscribe
   *  to the frame rate just to say somebody's name. */
  const bodiesRef = useRef<BodyView[]>([]);
  bodiesRef.current = bodies;
  const [codex, setCodex] = useState<ConceptView[]>([]);
  const [collectives, setCollectives] = useState<CollectiveView[]>([]);
  /** The places the band has held (S6): the Codex shows them, the map can find them. */
  const [places, setPlaces] = useState<CampView[]>([]);
  /** The one policy the band shares: how far it has learned and what it read. */
  const [policy, setPolicy] = useState<WorldState['policy']>(null);
  /** The perturbations of the air in force: the screen's sky is the simulated sky. */
  const [forcings, setForcings] = useState<ForcingView[]>([]);
  /** The ground this world has moved: the map draws the field the server reads. */
  const [ground, setGround] = useState<ShiftView[]>([]);
  /**
   * The path the hand has drawn on the ground with the brush, flat tile pairs.
   * It is the hand's gesture, not the world's state: nothing of it is stored
   * until the act is taken, and then it is the record's footprint.
   */
  const [stroke, setStroke] = useState<number[] | null>(null);
  /**
   * The tile the ground editor is open on, or null when it is closed.
   *
   * The editor is a *mode*: while it is open the brush is in the hand and every
   * stroke on the map is ground moving. It is not a window over the map and it
   * does not close after a stroke — that was the tool it replaces, and a mode is
   * the only shape in which a hand can keep painting.
   */
  const [editorAt, setEditorAt] = useState<{ x: number; y: number } | null>(null);
  /** The fronts the world has burning: the scar the map paints is this list. */
  const [fires, setFires] = useState<FireView[]>([]);
  /** The ground the band has eaten: the map draws the cover it has taken. */
  const [foraged, setForaged] = useState<PickMarkView[]>([]);
  /** The herds the band has taken from: the animals the map draws derive from these. */
  const [herds, setHerds] = useState<FaunaMarkView[]>([]);
  /** The masses of matter the band has raised, from the authoritative state. */
  const [structures, setStructures] = useState<StructureView[]>([]);
  /** The distant cohorts open now, and how many closed, from the state (S7). */
  const [cohorts, setCohorts] = useState<CohortView[]>([]);
  const [cohortsClosed, setCohortsClosed] = useState(0);
  /** The requests a hand has left on the ground, from the authoritative state. */
  const [orders, setOrders] = useState<OrderView[]>([]);
  /** Bumped when an act changed the state: the poll reloads now, not in four seconds. */
  const [stateSeq, setStateSeq] = useState(0);
  const refreshState = useCallback(() => setStateSeq((v) => v + 1), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [followingId, setFollowingId] = useState<string | null>(null);
  /** What the hand is pointing at: the world menu opens on this hit. */
  const [menu, setMenu] = useState<WorldHit | null>(null);
  /** Lines a body has just answered, drawn over its head until they expire. */
  const [bubbles, setBubbles] = useState<Bubble[]>([]);

  /**
   * A line said in the world, over the head of whoever said it.
   *
   * One bubble per body: a second answer replaces the first instead of stacking,
   * because a body has one mouth. The duration grows with the length of the line
   * — a long sentence is not gone before it has been read — but it is bounded,
   * since the map must never become a wall of text. It is declared up here
   * because the socket handler below already needs it, and a `const` read before
   * its line is a crash, not a warning.
   */
  const bubbleSeq = useRef(0);
  const say = useCallback((
    bodyId: string,
    text: string,
    via: 'network' | 'fallback' = 'network',
    kind: 'chat' | 'talk' = 'chat',
  ) => {
    if (!text) return;
    bubbleSeq.current += 1;
    const key = `b${bubbleSeq.current}`;
    const until = Date.now() + Math.min(14_000, 5_000 + text.length * 55);
    setBubbles((rows) => [...rows.filter((b) => b.bodyId !== bodyId), { key, bodyId, text, until, via, kind }]);
  }, []);
  const expireBubble = useCallback((key: string) => {
    setBubbles((rows) => rows.filter((b) => b.key !== key));
  }, []);
  /**
   * The name over a bubble: read from the live band, never stored in the line.
   *
   * Names are the world's own (S3): a person can be nameless, and a name can be
   * learned or lost. Reading it at draw time keeps the bubble honest — it shows
   * who the body is *now*, and shows nothing rather than a stale label.
   */
  const nameOf = useCallback((bodyId: string) => {
    const body = bodiesRef.current.find((row) => row.id === bodyId) ?? null;
    return body?.name ?? null;
  }, []);

  /** Who has a line on screen right now: their badge would be a second mark. */
  const speaking = useMemo(() => new Set(bubbles.map((b) => b.bodyId)), [bubbles]);

  /**
   * An exchange between two inhabitants, said on the screen they are standing on.
   *
   * Two things decide what a viewer gets. **Distance**: the words are drawn only
   * if the camera is inside `TALK.READ_TILES` of the place the conversation is
   * happening, because a player across a valley does not hear two people talking
   * — beyond that the map shows the badge over the heads (`ActionBadges`) and
   * nothing else, which is the difference between a rumour and a fact. **Order**:
   * the lines are revealed one after the other, never all at once, because an
   * exchange that appears as a block is a transcript and a transcript is not two
   * people speaking.
   *
   * `seen` remembers the exchanges whose words have already been drawn: the same
   * conversation arrives once as a message and then again with every tick while it
   * holds, and a line of it must not be re-said on every frame.
   */
  const seenTalks = useRef(new Set<string>());
  const speakLines = useCallback((talk: TalkView) => {
    const planned = planTalkBubbles(talk, engineRef.current?.cameraTile() ?? null, seenTalks.current, TALK_LINE_GAP_MS);
    const via = talk.via === 'network' ? 'network' as const : 'fallback' as const;
    for (const line of planned) {
      if (line.delayMs === 0) say(line.bodyId, line.text, via, 'talk');
      else window.setTimeout(() => say(line.bodyId, line.text, via, 'talk'), line.delayMs);
    }
  }, [say]);

  const t = dict(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    persist('ais.lang', lang);
  }, [lang]);

  // Load the world hint (seed + deterministic spawn) before authentication:
  // the login screen is itself a view of the same living landscape.
  useEffect(() => {
    let alive = true;
    api.publicWorld()
      .then((w) => {
        if (!alive) return;
        setWorld(w);
        setServerOk(true);
        setSimMinutes(w.tick);
        setSpeed(w.speed);
        setPaused(w.paused);
      })
      .catch(() => {
        const spawn = findSpawn(FALLBACK_SEED);
        if (!alive) return;
        setWorld({
          id: 'local', name: 'society', seed: FALLBACK_SEED, tick: 0, speed: 1, paused: false,
          spawn: { ...spawn },
        });
        setServerOk(false);
        setSimMinutes(0);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (preview) {
      setAuthState('authenticated');
      return;
    }
    let alive = true;
    api.me()
      .then((s) => { if (alive) { setSession(s); setAuthState('authenticated'); } })
      .catch(() => { if (alive) setAuthState('anonymous'); });
    return () => { alive = false; };
  }, [preview]);

  useEffect(() => {
    if (!session) return;
    setWorld(session.world);
    setSimMinutes(session.world.tick);
    setSpeed(session.world.speed);
    setPaused(session.world.paused);
  }, [session]);

  // Authoritative tick stream. If it never arrives, the engine keeps its own
  // deterministic clock between snapshots, so the world never stops.
  /**
   * Everything a new world touches, in one place: the seed reaches the map
   * through `world`, the band and the chronicle start empty, and the camera
   * returns to the new spawn because the old coordinates belong to a world that
   * no longer exists.
   */
  const applyNewWorld = useCallback((w: PublicWorld) => {
    setWorld(w);
    setSimMinutes(w.tick);
    setSpeed(w.speed);
    setPaused(w.paused);
    setBodies([]);
    setChroniclePages([]);
    setCodex([]);
    setPlaces([]);
    setPolicy(null);
    setSelectedId(null);
    setFollowingId(null);
    setFrame(null);
    setMapVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!session || preview || !serverOk) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    } catch {
      return;
    }
    ws.onmessage = (ev) => {
      try {
        const m = JSON.parse(String(ev.data)) as {
          type?: string; tick?: number; speed?: number; paused?: boolean; bodies?: BodyView[];
          world?: PublicWorld; bodyId?: string; answer?: string; via?: string; forcings?: ForcingView[];
          ground?: ShiftView[]; fires?: FireView[]; talk?: TalkView; talks?: TalkView[];
        };
        // Somebody spoke to a body — this screen's player or another who shares
        // the world — so the words hang over the head of the body that answered.
        if (m.type === 'speech' && m.bodyId && m.answer) {
          say(m.bodyId, m.answer, m.via === 'fallback' ? 'fallback' : 'network');
          return;
        }
        // Two inhabitants of this world spoke to each other. The words are drawn
        // where they were said, if this viewer is close enough to hear them.
        if (m.type === 'talk' && m.talk) {
          speakLines(m.talk);
          return;
        }
        if (m.type === 'reset' && m.world) {
          // Somebody reset this world (its owner in another tab, an admin from
          // the panel): this screen follows instead of keeping a dead seed.
          applyNewWorld(m.world);
          return;
        }
        if (m.type === 'tick' && typeof m.tick === 'number') {
          setSimMinutes(m.tick);
          setSpeed(m.speed ?? 1);
          setPaused(!!m.paused);
          setWorld((w) => (w ? { ...w, tick: m.tick!, speed: m.speed ?? w.speed, paused: !!m.paused } : w));
          // The band travels with the tick: the map never invents a body.
          if (Array.isArray(m.bodies)) setBodies(m.bodies);
          // The air travels with the tick too: a storm the world raised on its
          // own has no act behind it, and one whose time is over is gone. Either
          // way the sky on this screen is the sky the server simulates.
          if (Array.isArray(m.forcings)) setForcings(m.forcings);
          // The ground the world moved and the fronts it has: a crater struck by
          // a fall, and the fire it started, arrive with no act behind them.
          if (Array.isArray(m.ground)) setGround(m.ground);
          if (Array.isArray(m.fires)) setFires(m.fires);
          // The conversations still holding. The words of one that was already
          // delivered travel with it, so a screen that opens in the middle of an
          // exchange sees what the two are saying instead of two bodies standing
          // still for no visible reason. `seenTalks` is pruned to the live ones,
          // so the memory of what has been said is bounded by the world, not by
          // the length of a session.
          if (Array.isArray(m.talks)) {
            const live = new Set<string>();
            for (const talk of m.talks) {
              live.add(talk.id);
              speakLines(talk);
            }
            for (const id of seenTalks.current) if (!live.has(id)) seenTalks.current.delete(id);
          }
        }
      } catch { /* ignore malformed frame */ }
    };
    return () => { ws?.close(); };
  }, [session, preview, serverOk, applyNewWorld, say, speakLines]);

  useEffect(() => {
    engineRef.current?.setLayers({ weather: layers.weather, clouds: layers.clouds, shadows: layers.shadows });
  }, [layers]);

  useEffect(() => {
    engineRef.current?.setBodies(bodies);
  }, [bodies, engineLoading]);

  // The population is what the simulation says it is: the bodies still breathing
  // in the authoritative state, not a number this screen keeps for itself.
  const aliveCount = useMemo(() => bodies.reduce((n, b) => n + (b.alive ? 1 : 0), 0), [bodies]);

  // Two directions, kept apart. The engine owns what is selected on the map and
  // notifies this screen; `selectBody` is this screen asking the engine. Calling
  // the engine from inside its own notification is an infinite recursion
  // (engine.selectBody -> onSelect -> engine.selectBody -> ...), which is what a
  // click on a body used to do: the whole page blew the stack.
  /**
   * On a phone the drawer and the sheet are the same panel: choosing a body makes
   * the sheet take the drawer's place instead of stacking on top of it, which is
   * what a 390 px screen showed when both were open.
   */
  const narrowScreen = useCallback((): boolean => (
    typeof window !== 'undefined' &&
    window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`).matches
  ), []);

  // On a phone the inhabitant sheet covers the lower part of the screen. The
  // camera reserves exactly that much, so a followed body stays in the free part
  // of the frame instead of behind the panel that describes it. The sheet grows
  // and shrinks with the body (wounds, needs, actions), so the strip is observed
  // rather than measured once.
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    let observer: ResizeObserver | null = null;
    let watched: Element | null = null;
    let frame = 0;

    // The wrapper is the box the player sees; `.body-sheet` inside it is the
    // panel's own content, which is taller than the scroll box that clips it.
    const sheetNow = (): Element | null => (
      narrowScreen() && selectedId ? document.querySelector('.map-body-sheet') : null
    );

    const apply = (): void => {
      const sheet = sheetNow();
      if (sheet !== watched) {
        observer?.disconnect();
        watched = sheet;
        if (sheet) {
          observer = observer ?? new ResizeObserver(() => apply());
          observer.observe(sheet);
        }
      }
      // The camera works in CSS pixels, the panel reports its own height.
      engine.setViewInset(sheet ? sheet.getBoundingClientRect().height : 0);
    };

    frame = window.requestAnimationFrame(apply);
    window.addEventListener('resize', apply);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', apply);
      observer?.disconnect();
      engine.setViewInset(0);
    };
  }, [narrowScreen, selectedId]);

  const onSelectFromMap = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id && narrowScreen()) setDrawer(null);
  }, [narrowScreen]);

  const selectBody = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id && narrowScreen()) setDrawer(null);
    engineRef.current?.selectBody(id);
  }, [narrowScreen]);

  const followBody = useCallback((id: string | null) => {
    setFollowingId(id);
    engineRef.current?.followBody(id);
    if (id) setSelectedId(id);
  }, []);

  /**
   * Take the map to a place a record is about.
   *
   * The chronicle and the Codex are windows, not maps: a reader who reads *a
   * fire at 812, 640* wants the world to show them that ground. The camera moves
   * and the drawer closes where the screen is too narrow to hold both — on a
   * phone the map is the whole screen, and a panel that stayed open would hide
   * the place it just went to.
   */
  const locateAt = useCallback((place: { x: number; y: number }) => {
    engineRef.current?.centreOn(place.x, place.y);
    if (narrowScreen()) setDrawer(null);
  }, [narrowScreen]);

  /**
   * Speaking with a body implies seeing it: the chat takes the right column of
   * the map and the body becomes the selected one, so the words in the panel and
   * the bubble over the head belong to the same person.
   */
  const openTalk = useCallback((id: string) => {
    setTalkId(id);
    selectBody(id);
  }, [selectBody]);

  // Closing is stable: this screen re-renders on every drawn frame, and a panel
  // whose `onClose` changes sixty times a second re-runs its own effects at the
  // same rate (it is how the gateway's buttons came to blink).
  const closeChat = useCallback(() => {
    setTalkId(null);
    selectBody(null);
  }, [selectBody]);
  const closeLlm = useCallback(() => setLlmOpen(false), []);
  const closeTalkWindow = useCallback(() => setTalkId(null), []);

  /** Matter entered a body: the hand that brought it is told what was taken. */
  const onGift = useCallback((gift: GiftView) => {
    const amount = gift.absorbed >= 10 ? String(Math.round(gift.absorbed)) : gift.absorbed.toFixed(2);
    const unit = gift.unit === 'kcal' ? 'kcal' : 'L';
    // Who took it is the name the world gave, read from the frame the map is
    // already drawing — never the engine's key, which is not a person's name.
    const name = bodiesRef.current.find((b) => b.id === gift.bodyId)?.name ?? dict(lang).unnamedPerson;
    setToast(lang === 'it'
      ? `${name} ha preso ${amount} ${unit}.`
      : `${name} took ${amount} ${unit}.`);
  }, [lang]);

  useEffect(() => {
    engineRef.current?.setReducedMotion(reducedMotion);
    persist('ais.reducedMotion', reducedMotion ? '1' : '0');
  }, [reducedMotion]);

  // The frame rate is one number for the whole client: the map takes it through
  // `MapCanvas`, the overlays that follow the map read it from the module holder,
  // and both are told here. It changes nothing in the world — the clock runs on
  // elapsed time — so it is remembered and applied without a reload.
  useEffect(() => {
    setGameFps(fps);
    persist(FPS_STORAGE_KEY, String(fps));
  }, [fps]);

  useEffect(() => {
    engineRef.current?.setForcings(forcings);
  }, [forcings]);

  useEffect(() => {
    engineRef.current?.setShifts(ground);
  }, [ground]);

  useEffect(() => {
    engineRef.current?.setFires(fires);
  }, [fires]);

  useEffect(() => {
    engineRef.current?.setPicks(foraged);
  }, [foraged]);

  useEffect(() => {
    engineRef.current?.setHerds(herds);
  }, [herds]);

  // The heaps the band has raised are drawn where the state says they stand:
  // matter lifted off the ground and piled, in the 2D isometric world.
  useEffect(() => {
    engineRef.current?.setStructures(structures);
  }, [structures]);

  // The requests a hand has left on the ground are drawn where the state says
  // they stand: an ask the band has not answered yet is part of the world.
  useEffect(() => {
    engineRef.current?.setOrders(orders);
  }, [orders]);

  // The ground each living settlement stands on (S6) is drawn where the state
  // says it is: the footprint of the place, at its own elevation, on the map.
  useEffect(() => {
    engineRef.current?.setPlaces(places);
  }, [places]);

  // The band, from the authoritative state. The tick stream carries it too;
  // this is the first snapshot after login and the recovery path if the socket
  // never opens (the world must be visible with the browser's socket blocked).
  useEffect(() => {
    if (!session || preview) return;
    let alive = true;
    const load = (): void => {
      api.state()
        .then((st) => {
          if (!alive) return;
          if (Array.isArray(st.bodies)) setBodies(st.bodies);
          if (Array.isArray(st.codex)) setCodex(st.codex);
          if (Array.isArray(st.collectives)) setCollectives(st.collectives);
          // The places are state, with the world's own dates on them: the Codex
          // reads them from here, never from a name written in the client.
          if (Array.isArray(st.places)) setPlaces(st.places);
          // The shared mind is state too: the learning block reads the same
          // policy the tick trains, from the same record.
          setPolicy(st.policy ?? null);
          // The perturbations of the air are state, not a decoration: the map's
          // own weather field has to be the one the server simulates.
          if (Array.isArray(st.forcings)) setForcings(st.forcings);
          // The moved ground is state too: a hill the world moved is drawn where
          // the water, the walk and the bodies find it.
          if (Array.isArray(st.ground)) setGround(st.ground);
          // The fronts are state: the burnt ground on the map is the ground the
          // bodies forage on, read from the same records.
          if (Array.isArray(st.fires)) setFires(st.fires);
          // The eaten ground is state too: the thinning on the map is the ground
          // the feet find, read from the same marks the body layer senses.
          if (Array.isArray(st.foraged)) setForaged(st.foraged);
          // The herds the band has taken from are state too: the animals on the
          // map are derived from the seed and these marks together.
          if (Array.isArray(st.herds)) setHerds(st.herds);
          // The heaps the band has raised are state in the full sense: matter
          // taken off the ground and piled where a body put it. The drawer reads
          // them as the world's own quantities, never as a named object.
          if (Array.isArray(st.structures)) setStructures(st.structures);
          // The distant cohorts are state too (S7, issue #13): the World drawer
          // reads how much of the world is lived at the cohort clock.
          if (Array.isArray(st.cohorts)) setCohorts(st.cohorts);
          if (typeof st.cohortsClosed === 'number') setCohortsClosed(st.cohortsClosed);
          // The requests a hand has left on the ground are state too: a request
          // stands at a place until a body answers it or it lapses, and the map
          // shows the ask where it stands.
          if (Array.isArray(st.orders)) setOrders(st.orders);
        })
        .catch(() => { /* the map keeps the bodies it already has */ });
    };
    load();
    const id = setInterval(load, 4000);
    return () => { alive = false; clearInterval(id); };
  }, [session, preview, stateSeq]);

  /**
   * The chronicle is a record, so the drawer opens on a *page* of it and the rest
   * is asked for: the head page is refreshed on the same cadence the world writes
   * on, and the older pages are appended by whoever is reading. A filter belongs to
   * the question, so changing it starts a new list of pages — the old ones answered
   * another question — and the count beside the list is the record's own length,
   * not the number of rows on screen.
   */
  useEffect(() => {
    if (drawer !== 'chronicle') return;
    let alive = true;
    const head = (reset: boolean): void => {
      api.chronicle({ kind: chronicleFilter })
        .then((page) => {
          if (!alive) return;
          setChroniclePages((pages) => (reset || !pages.length ? [page] : mergeHead(pages, page)));
        })
        .catch(() => { /* the drawer keeps the pages it already has */ });
    };
    head(true);
    const id = setInterval(() => head(false), 8000);
    return () => { alive = false; clearInterval(id); };
  }, [drawer, chronicleFilter]);

  /** The next page of the same question, older than every row on screen. */
  const loadChronicleOlder = useCallback((): void => {
    const cursor = oldestId(chroniclePages);
    if (cursor === null || chronicleLoading || !hasMorePages(chroniclePages)) return;
    setChronicleLoading(true);
    api.chronicle({ kind: chronicleFilter, before: cursor })
      .then((page) => {
        if (page.events.length) setChroniclePages((pages) => appendPage(pages, page));
      })
      .catch(() => { /* the reader stays where they are, the control is still there */ })
      .finally(() => setChronicleLoading(false));
  }, [chronicleLoading, chroniclePages, chronicleFilter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setDrawer(null);
        setSettingsOpen(false);
        setUserMenu(false);
        setMenu(null);
        engineRef.current?.askBody(null);
        engineRef.current?.setForcePreview(null);
        engineRef.current?.setGroundPreview(null);
        engineRef.current?.setFirePreview(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(id);
  }, [toast]);

  const spawnPoint = useMemo<SpawnPoint | null>(() => {
    if (!world) return null;
    const s = world.spawn;
    return {
      x: s.x, y: s.y, biome: s.biome as BiomeId, temperature: s.temperature, height: s.height,
      score: s.score, waterKind: (s.waterKind as SpawnPoint['waterKind']) ?? null,
      waterDistance: s.waterDistance, mountainDistance: s.mountainDistance,
    };
  }, [world]);

  const onFrame = useCallback((info: FrameInfo) => {
    setFrame(info);
  }, []);

  /**
   * The ring the air panel draws on the ground. Stable across renders on
   * purpose: this screen re-renders on every drawn frame, and an effect that
   * clears and redraws the ring sixty times a second would flicker.
   */
  const onAirPreview = useCallback((p: { x: number; y: number; radiusTiles: number | null } | null) => {
    engineRef.current?.setForcePreview(p);
  }, []);

  /** The footprint of the ground about to be moved, and the spark about to be struck. */
  const onGroundPreview = useCallback((p: GroundPreview | null) => {
    engineRef.current?.setGroundPreview(p);
  }, []);
  const onFirePreview = useCallback((p: { x: number; y: number } | null) => {
    engineRef.current?.setFirePreview(p);
  }, []);

  /**
   * The brush is in the hand, or it has been put down.
   *
   * With a tool in the hand a press on the map paints instead of panning; the
   * engine reports the tiles the hand crosses and this screen keeps the path.
   * Putting the tool down drops the stroke — a gesture nobody is drawing any
   * more must not be left as a shape on the ground.
   */
  const onBrush = useCallback((on: boolean) => {
    engineRef.current?.setPaintMode(on);
    if (!on) setStroke(null);
  }, []);

  const onPaintStroke = useCallback((drawn: PaintStroke) => {
    setStroke((prev) => appendStrokeSample(prev, drawn));
  }, []);

  const onClearStroke = useCallback(() => {
    setStroke(null);
    engineRef.current?.setGroundPreview(null);
  }, []);

  /**
   * The menu hands the ground over to the editor and gets out of the way.
   *
   * Opening it on a place is the confirmation the act needs, and the panel says
   * so in its own header: every stroke from here moves the ground, is recorded,
   * and can be taken back. A two-step button on every stroke cannot be a mode.
   *
   * The stroke starts as the tile the editor was opened on, so a preset is
   * usable with a single press: the panel answers about that ground at once
   * instead of waiting for a drag. The first sample of the next gesture begins a
   * new stroke (`appendStrokeSample`), so nothing is joined to it.
   */
  const openEditor = useCallback((point: { x: number; y: number }) => {
    setMenu(null);
    setStroke([Math.round(point.x), Math.round(point.y)]);
    setEditorAt({ x: Math.round(point.x), y: Math.round(point.y) });
  }, []);
  const closeEditor = useCallback(() => {
    // The editor's own effect puts the brush down when it unmounts; this only
    // drops the mode and the shape of a stroke nobody is drawing any more.
    setEditorAt(null);
    setStroke(null);
    engineRef.current?.setGroundPreview(null);
  }, []);

  /**
   * The world was asked what it has under the pointer.
   *
   * Asking about a body *marks* it, and does not open its sheet: the menu is the
   * question and the sheet is a whole panel about one person, so the sheet
   * arrives only when the menu's own entry asks for it. A right click that
   * opened both panels put the answer on top of the map the player was pointing
   * at, and on a phone it covered the lower half of the screen.
   */
  const openMenu = useCallback((hit: WorldHit) => {
    setMenu(hit);
    engineRef.current?.askBody(hit.bodyId);
  }, []);

  /**
   * Closing the menu also clears what it drew on the map: the rings of a preview
   * belong to the act being prepared, and an act that is no longer prepared must
   * not leave a promise painted on the ground.
   */
  const closeMenu = useCallback(() => {
    setMenu(null);
    engineRef.current?.askBody(null);
    engineRef.current?.setForcePreview(null);
    engineRef.current?.setGroundPreview(null);
    engineRef.current?.setFirePreview(null);
  }, []);

  const onLoading = useCallback((loading: boolean, progress: number) => {
    setEngineLoading(loading);
    setLoadingProgress(progress);
  }, []);

  const onEngine = useCallback((engine: WorldEngine | null) => {
    engineRef.current = engine;
    if (engine) {
      engine.setLayers({ weather: layers.weather, clouds: layers.clouds, shadows: layers.shadows });
      engine.setReducedMotion(reducedMotion);
      engine.setBodies(bodies);
    }
  }, [layers, reducedMotion, bodies]);

  const changeSpeed = useCallback(async (s: number, p: boolean) => {
    const before = { speed, paused };
    // The optimistic move keeps the header responsive while the request is in
    // flight; the answer is what the header finally shows, because the server
    // answers with the pace the world is really living at (a request above the
    // live ceiling comes back snapped to it) and with the pause it stored.
    setSpeed(s);
    setPaused(p);
    setWorld((w) => (w ? { ...w, speed: s, paused: p } : w));
    if (!session || preview) return;
    try {
      const updated = await api.setSpeed(s, p);
      setSpeed(updated.speed);
      setPaused(updated.paused);
      setWorld(updated);
    } catch {
      // A refused change leaves the world as it was: the header must not keep
      // advertising a speed the server never accepted.
      setSpeed(before.speed);
      setPaused(before.paused);
      setWorld((w) => (w ? { ...w, speed: before.speed, paused: before.paused } : w));
      setToast(lang === 'it' ? 'Non è stato possibile cambiare la velocità.' : 'The speed change was refused.');
    }
  }, [session, preview, lang, speed, paused]);

  /**
   * A reset is a *new world* under the same name: a new seed (the one the
   * administrator typed, or one the server draws), therefore a new spawn, a new
   * band, the clock at its first tick and the chronicle emptied. The map is
   * keyed by the seed, so it is rebuilt from nothing rather than reloaded.
   */
  const resetWorld = useCallback(async (seed?: number) => {
    setDrawer(null);
    // A reset is a different world: a menu opened on the old one points at a
    // place that no longer exists.
    closeMenu();
    if (!session || preview) {
      setMapVersion((v) => v + 1);
      setSimMinutes(0);
      setChroniclePages([]);
      setToast(lang === 'it' ? 'Mondo rigenerato.' : 'World regenerated.');
      return;
    }
    try {
      const w = await api.resetWorld(seed);
      applyNewWorld(w);
      setToast(lang === 'it' ? `Nuovo mondo, seed ${w.seed}.` : `New world, seed ${w.seed}.`);
    } catch (err) {
      const refused = String((err as Error)?.message ?? '');
      setToast(lang === 'it'
        ? `La rigenerazione è stata rifiutata${refused ? ` (${refused})` : ''}.`
        : `The reset was refused${refused ? ` (${refused})` : ''}.`);
    }
  }, [session, preview, lang, closeMenu]);

  const renameWorld = useCallback(async (name: string) => {
    if (!session || preview || !name) return;
    try {
      const w = await api.renameWorld(name);
      setWorld(w);
      setToast(lang === 'it' ? 'Mondo rinominato.' : 'World renamed.');
    } catch {
      setToast(lang === 'it' ? 'La rinomina è stata rifiutata.' : 'The rename was refused.');
    }
  }, [session, preview, lang]);

  const exportSnapshot = useCallback(() => {
    if (!session) {
      setToast(lang === 'it' ? 'Serve una sessione per esportare.' : 'Sign in to export a snapshot.');
      return;
    }
    window.open('/api/world/snapshot', '_blank', 'noopener');
  }, [session, lang]);

  // A body that leaves the world while the camera is holding it releases it.
  useEffect(() => {
    if (followingId && !bodies.some((b) => b.id === followingId)) setFollowingId(null);
    if (selectedId && !bodies.some((b) => b.id === selectedId)) setSelectedId(null);
  }, [bodies, followingId, selectedId]);

  const handleSession = useCallback((s: Session) => {
    setSession(s);
    setAuthState('authenticated');
    setWorld(s.world);
    setSimMinutes(s.world.tick);
    setSpeed(s.world.speed);
    setPaused(s.world.paused);
    setMapVersion((v) => v + 1);
  }, []);

  const logout = useCallback(async () => {
    setUserMenu(false);
    setDrawer(null);
    closeMenu();
    try { await api.logout(); } catch { /* cookie is cleared client-side anyway */ }
    setSession(null);
    setAuthState('anonymous');
  }, [closeMenu]);

  const dismissTutorial = useCallback(() => {
    setTutorial(false);
    persist('ais.tutorial', 'done');
  }, []);

  useEffect(() => {
    if (!tutorial) return;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') dismissTutorial(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tutorial, dismissTutorial]);

  const inGame = authState === 'authenticated';
  // The preview is the map before login: it may open the drawers, but it is not
  // the master admin and never sees the gateway panel.
  const user = session?.user ?? (preview ? { id: 'preview', email: '', displayName: 'preview', role: 'admin' as const, master: false } : null);
  // A world's owner administers that world; the game's configuration is the master's.
  const canAdmin = user?.role === 'admin' || !!session?.canAdmin;
  const ready = !!world && !!spawnPoint;

  // The hour and the weather are painted by the map's own pipeline, inside the
  // scene and under its lights (`render/grade.ts`): the night and the storm are
  // the light the world is lit by, not a film above the canvas. What is left to
  // the DOM is the light the *sky* throws on the edges of the picture — the warm
  // glow around the sun at its lowest and the fog's haze.
  const fog = frame?.weather.fog ?? 0;
  const warmth = frame ? Math.max(0, 1 - Math.abs(Math.min(20, Math.max(-3, frame.sun.altitude)) - 7) / 13) : 0;
  const azimuth = frame?.sun.azimuth ?? 180;
  const glowX = 50 + Math.sin((azimuth * Math.PI) / 180) * 62;
  const glowY = 48 - Math.cos((azimuth * Math.PI) / 180) * 62;
  const atmosphereStyle = {
    '--sun-x': `${glowX}%`,
    '--sun-y': `${glowY}%`,
    '--warm': `${warmth * 0.5}`,
    '--fog': `${fog * 0.45}`,
  } as CSSProperties;

  return (
    <div className={`app ${reducedMotion ? 'reduced-motion' : ''}`} data-lang={lang}>
      <div className="map-wrap">
        {ready && (
          <MapCanvas
            key={`${world!.seed}-${mapVersion}`}
            seed={world!.seed}
            spawn={spawnPoint!}
            simMinutes={simMinutes}
            speed={speed}
            paused={paused}
            maxFPS={fpsValue(fps)}
            ambient={!inGame}
            onFrame={onFrame}
            onLoading={onLoading}
            onEngine={onEngine}
            onSelect={onSelectFromMap}
            onContext={openMenu}
            onPaint={onPaintStroke}
          />
        )}
        {/* What each body is doing, over its head, wherever a word would not be
            heard: the map's answer at every zoom, drawn from the state. */}
        <ActionBadges
          bodies={bodies}
          engine={engineRef.current}
          lang={lang}
          speaking={speaking}
          enabled={layers.badges}
          onPick={selectBody}
        />
        {/* Words said in the world are drawn where they were said: over the head
            of the body that answered, above the map and below the panels. */}
        <SpeechLayer
          bubbles={bubbles}
          engine={engineRef.current}
          onExpire={expireBubble}
          onPick={selectBody}
          nameOf={nameOf}
        />
        <div className="atmosphere" style={atmosphereStyle} aria-hidden>
          {/* No night veil and no storm veil here: they are inside the scene,
              where a flame can be drawn after them and stay warm. */}
          <div className="grade grade-warm" />
          <div className="grade grade-fog" />
          <div className="vignette" />
        </div>
      </div>

      {inGame && (
        <div className="ui">
          <TopBar
            frame={frame}
            worldName={world?.name ?? '—'}
            user={user}
            preview={preview}
            lang={lang}
            paused={paused}
            speed={speed}
            canSpeed={user?.role === 'admin'}
            live={serverOk && !!session}
            population={aliveCount}
            onToggleLang={() => setLang(lang === 'en' ? 'it' : 'en')}
            onPause={() => (user?.role === 'admin'
              ? changeSpeed(speed, !paused)
              // The command is always visible; for a visitor it is the world's
              // to refuse, and the refusal is said out loud instead of a dead
              // button that does nothing.
              : setToast(t.speedAdminOnly))}
            onSpeed={(s) => changeSpeed(s, false)}
            onSettings={() => setSettingsOpen(true)}
            onLogout={logout}
            onOpenUser={() => setUserMenu((v) => !v)}
          />

          <nav className="rail" aria-label="Sections">
            <RailButton label={t.world} active={drawer === 'world'} onClick={() => setDrawer(drawer === 'world' ? null : 'world')} icon={<WorldIcon />} />
            <RailButton label={t.chronicle} active={drawer === 'chronicle'} onClick={() => setDrawer(drawer === 'chronicle' ? null : 'chronicle')} icon={<ChronicleIcon />} />
            <RailButton label={t.codex} active={drawer === 'codex'} onClick={() => setDrawer(drawer === 'codex' ? null : 'codex')} icon={<CodexIcon />} />
            <RailButton label={t.inhabitants} active={drawer === 'inhabitants'} onClick={() => setDrawer(drawer === 'inhabitants' ? null : 'inhabitants')} icon={<InhabitantsIcon />} />
            {canAdmin && (
              <RailButton label={t.admin} active={drawer === 'admin'} onClick={() => setDrawer(drawer === 'admin' ? null : 'admin')} icon={<AdminIcon />} />
            )}
          </nav>

          {drawer && (
            <Drawer
              kind={drawer}
              lang={lang}
              frame={frame}
              world={world}
              user={user}
              policy={policy}
              population={aliveCount}
              structures={structures}
              cohorts={cohorts}
              cohortsClosed={cohortsClosed}
              chronicle={chronicle}
              chroniclePages={chroniclePages}
              chronicleFilter={chronicleFilter}
              chronicleLoading={chronicleLoading}
              onChronicleFilter={setChronicleFilter}
              onLoadChronicleOlder={loadChronicleOlder}
              bodies={bodies}
              codex={codex}
              collectives={collectives}
              places={places}
              selectedId={selectedId}
              followingId={followingId}
              onLocate={locateAt}
              onSelect={selectBody}
              onFollow={followBody}
              onClose={() => setDrawer(null)}
              onSpeed={changeSpeed}
              onReset={resetWorld}
              onExport={exportSnapshot}
              onRename={renameWorld}
              worldAdmin={canAdmin}
              onTalk={openTalk}
              talkingId={talkId}
              onOpenLlm={() => setLlmOpen(true)}
            />
          )}

          {/* The world menu, opened where the hand pointed. It is not a section
              of a drawer: it is the world answering a question about a place,
              and it goes away with the answer. */}
          {menu && (
            <WorldMenu
              hit={menu}
              lang={lang}
              world={world}
              user={user}
              frame={frame}
              bodies={bodies}
              codex={codex}
              orders={orders}
              forcings={forcings}
              ground={ground}
              fires={fires}
              following={menu.bodyId != null && menu.bodyId === followingId}
              onClose={closeMenu}
              onTalk={openTalk}
              onSelect={selectBody}
              onFollow={followBody}
              onGift={onGift}
              onChanged={refreshState}
              onWeatherPreview={onAirPreview}
              onGroundPreview={onGroundPreview}
              onFirePreview={onFirePreview}
              onOpenEditor={openEditor}
            />
          )}

          {/* The ground editor is a *mode* of the map, not a window over it: it
              is docked to a corner so the ground under the hand stays visible,
              the brush stays in the hand while it is open, and every stroke is a
              record the panel can take back. */}
          {editorAt && session && (
            <GroundEditor
              lang={lang}
              seed={world?.seed ?? 0}
              ground={ground}
              stroke={stroke}
              onChanged={refreshState}
              onClose={closeEditor}
              onPreview={onGroundPreview}
              onBrush={onBrush}
              onClearStroke={onClearStroke}
            />
          )}

          {/* The right column of the map holds one window at a time: what the
              body *is*, or what passes between it and the player. They are not
              sections of one panel — a transcript buried under needs is a
              transcript nobody reads — so opening the chat takes the place of
              the sheet, and the sheet is one click away. */}
          {(() => {
            const talking = bodies.find((b) => b.id === talkId) ?? null;
            if (talking) {
              return (
                <div className="map-body-sheet map-npc-chat">
                  <NpcChat
                    lang={lang}
                    body={talking}
                    following={talking.id === followingId}
                    onFollow={() => followBody(talking.id === followingId ? null : talking.id)}
                    onClose={closeChat}
                    onDetails={closeTalkWindow}
                    onAnswer={say}
                    onGift={onGift}
                    onChanged={refreshState}
                  />
                </div>
              );
            }
            const body = bodies.find((b) => b.id === selectedId) ?? null;
            if (!body) return null;
            return (
              <div className="map-body-sheet">
                <BodySheetLive
                  lang={lang}
                  body={body}
                  following={body.id === followingId}
                  onFollow={() => followBody(body.id === followingId ? null : body.id)}
                  onClose={() => selectBody(null)}
                  onTalk={body.alive ? () => openTalk(body.id) : undefined}
                  names={(id) => bodies.find((b) => b.id === id)?.name ?? null}
                  bodies={bodies}
                  onPick={(id) => selectBody(id)}
                  onLocate={locateAt}
                />
              </div>
            );
          })()}

          <div className="map-top-right">
            {frame && (
              <Compass sun={frame.sun} moon={frame.moon} moonIllumination={frame.moonIllumination} />
            )}
          </div>

          {layers.minimap && frame && spawnPoint && (
            <div className="map-bottom-left">
              <Minimap seed={world!.seed} center={{ x: frame.camera.x, y: frame.camera.y }} zoom={frame.zoom} spawn={spawnPoint} people={frame.people} />
            </div>
          )}

          <div className="help-line">{t.controls}</div>

          <div className="map-controls" role="group" aria-label={t.mapControls}>
            <button onClick={() => engineRef.current?.zoomIn()} title={`${t.zoom} +`} aria-label={`${t.zoom} +`}><PlusIcon /></button>
            <span className="zoom-readout">{Math.round((frame?.zoom ?? 1) * 100)}%</span>
            <button onClick={() => engineRef.current?.zoomOut()} title={`${t.zoom} −`} aria-label={`${t.zoom} −`}><MinusIcon /></button>
            <div className="ctrl-sep" />
            <button
              className={followingId ? 'active' : ''}
              disabled={!selectedId}
              onClick={() => followBody(followingId ? null : selectedId)}
              title={followingId ? t.releaseFollow : t.follow}
              aria-label={followingId ? t.releaseFollow : t.follow}
              aria-pressed={!!followingId}
            >
              <TargetIcon />
            </button>
            {((frame?.people.length ?? 0) > 1) && (
              <button
                onClick={() => engineRef.current?.cyclePeople()}
                title={`${t.nextGroup} (${(frame?.peopleAt ?? 0) + 1}/${frame?.people.length ?? 0})`}
                aria-label={`${t.nextGroup} (${(frame?.peopleAt ?? 0) + 1}/${frame?.people.length ?? 0})`}
              >
                <InhabitantsIcon />
              </button>
            )}
            <button onClick={() => engineRef.current?.reset()} title={t.recentre} aria-label={t.recentre}><TargetIcon /></button>
          </div>

          {userMenu && user && (
            <div className="user-menu">
              <div className="user-menu-name">{user.displayName}</div>
              <div className="user-menu-mail">{user.email || (preview ? 'local preview' : '')}</div>
              <div className="user-menu-role">{user.role === 'admin' ? t.adminOnly : 'user'}</div>
              {!preview && <button className="wide-btn" onClick={logout}>{t.signOut}</button>}
            </div>
          )}
        </div>
      )}

      {authState === 'anonymous' && !preview && ready && (
        <Login
          world={world}
          serverOk={serverOk}
          lang={lang}
          onLang={setLang}
          onSession={handleSession}
        />
      )}

      {engineLoading && ready && (
        <div className="loading-veil" aria-live="polite">
          <LogoMark size={48} />
          <div className="loading-title">{t.loadingWorld}</div>
          <div className="loading-sub">{t.loadingTerrain}</div>
          <div className="loading-bar"><span style={{ width: `${Math.round(loadingProgress * 100)}%` }} /></div>
        </div>
      )}

      {inGame && !engineLoading && tutorial && !preview && (
        <Tutorial lang={lang} onClose={dismissTutorial} />
      )}

      {inGame && llmOpen ? <LlmSettingsModal lang={lang} onClose={closeLlm} /> : null}

      <Settings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        lang={lang}
        onLang={setLang}
        reducedMotion={reducedMotion}
        onReducedMotion={setReducedMotion}
        layers={layers}
        onLayers={setLayers}
        fps={fps}
        onFps={setFps}
      />

      {/* The world can lose everybody. It is not an end of the game — the
          weather, the water, the ground and the chronicle go on — so the prompt is
          the one place the world can be given people again, and it stays. */}
      {inGame && !preview && (
        <ExtinctPrompt
          bodies={bodies}
          world={world}
          lang={lang}
          day={frame?.clock.dayOfYear ?? 1}
          year={frame?.clock.year ?? 1}
          canReset={canAdmin}
          onChanged={refreshState}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function RailButton({ label, active, onClick, icon }: { label: string; active: boolean; onClick: () => void; icon: React.ReactNode }) {
  return (
    <button className={`rail-btn ${active ? 'active' : ''}`} onClick={onClick} title={label} aria-label={label} aria-pressed={active}>
      {icon}
      <span>{label}</span>
    </button>
  );
}
