import type {
  BodySheetView, ChronicleEvent, ClimateFieldView, ClimateHistoryView, EraHistoryView, ExchangeView, FireLitView, ForceView, GiftView, GroundView, LlmCatalogue, PeoplesView,
  LlmLogEntry, LlmPayload, LlmProbeResult, MemoryHit, OrderView, PlayerView, PublicWorld, Session, SpeakView, WorldState,
} from './types';
import type { ChronPage } from './ui/chroniclepages';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const err = new Error((body as { error?: string })?.error ?? `HTTP ${res.status}`) as Error & { status: number; body: unknown };
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body as T;
}

export const api = {
  publicWorld: (): Promise<PublicWorld> => request('/api/public/world'),
  me: (): Promise<Session> => request('/api/auth/me'),
  login: (email: string, password: string, code?: string): Promise<Session> =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password, code }) }),
  logout: (): Promise<void> => request('/api/auth/logout', { method: 'POST', body: '{}' }),
  changePassword: (currentPassword: string, newPassword: string): Promise<Session> =>
    request('/api/auth/password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }),
  totpSetup: (): Promise<{ secret: string; uri: string; qr: string }> =>
    request('/api/auth/totp/setup', { method: 'POST', body: '{}' }),
  totpActivate: (code: string): Promise<{ recoveryCodes: string[] }> =>
    request('/api/auth/totp/activate', { method: 'POST', body: JSON.stringify({ code }) }),
  totpSkip: (): Promise<void> => request('/api/auth/totp/skip', { method: 'POST', body: '{}' }),
  state: (): Promise<WorldState> => request('/api/world/state'),
  /**
   * One page of the chronicle. The server answers a bounded page, the whole
   * length of the question it was asked, and whether anything older exists: the
   * cursor for the next page is the oldest row this one carries.
   */
  chronicle: (
    opts: { limit?: number; kind?: string | null; before?: number | null } = {},
  ): Promise<ChronPage & { filter: { kind: string }; events: ChronicleEvent[] }> => {
    const q = new URLSearchParams();
    if (opts.limit) q.set('limit', String(opts.limit));
    if (opts.kind && opts.kind !== 'all') q.set('kind', opts.kind);
    if (opts.before !== null && opts.before !== undefined) q.set('before', String(opts.before));
    const query = q.toString();
    return request(`/api/chronicle${query ? `?${query}` : ''}`);
  },
  /**
   * The world's climate history (S7, issue #13): the summary of every climate
   * event the chronicle recorded, with provenance, and one page of the record.
   */
  climateHistory: (
    opts: { limit?: number; kind?: string | null; before?: number | null } = {},
  ): Promise<ClimateHistoryView> => {
    const q = new URLSearchParams();
    if (opts.limit) q.set('limit', String(opts.limit));
    if (opts.kind && opts.kind !== 'all') q.set('kind', opts.kind);
    if (opts.before !== null && opts.before !== undefined) q.set('before', String(opts.before));
    const query = q.toString();
    return request(`/api/world/climate${query ? `?${query}` : ''}`);
  },
  /**
   * The world's own eras (S7, issue #13): each era opens when a new generation
   * is first born and its label is composed of the world's own counts.
   */
  eras: (): Promise<EraHistoryView> => request('/api/world/eras'),
  /**
   * The groups of living people and what each holds (S7, issue #13): their
   * words, ideas, practices, places and what they raised, read off the state
   * with a pair-by-pair comparison of what differs.
   */
  peoples: (): Promise<PeoplesView> => request('/api/world/peoples'),
  setSpeed: (speed: number, paused: boolean): Promise<PublicWorld> =>
    request('/api/world/speed', { method: 'POST', body: JSON.stringify({ speed, paused }) }),
  /** A reset is a new world: no seed means the engine picks one. */
  resetWorld: (seed?: number): Promise<PublicWorld> =>
    request('/api/world/reset', { method: 'POST', body: JSON.stringify(seed === undefined ? {} : { seed }) }),
  /**
   * A band arrives in the world that is already here: the seed, the ground, the
   * water, the weather, the records and the chronicle are untouched. Refused with
   * `NOT_EXTINCT` while somebody still breathes.
   */
  repopulate: (): Promise<{ count: number; bodyIds: string[]; tick: number; eventId: number }> =>
    request('/api/world/repopulate', { method: 'POST', body: '{}' }),
  renameWorld: (name: string): Promise<PublicWorld> =>
    request('/api/world/rename', { method: 'POST', body: JSON.stringify({ name }) }),

  // The player in the world: speech and matter, always on a named body and
  // always recorded. A refusal is a status with a code the sheet can explain.
  conversation: (bodyId: string, limit = 20): Promise<{ bodyId: string; exchanges: ExchangeView[] }> =>
    request(`/api/world/body/${encodeURIComponent(bodyId)}/conversation?limit=${limit}`),
  /**
   * What this body remembers — the last things it lived, or the ones its own
   * words reach. A store of its own, not the chronicle.
   */
  memories: (bodyId: string, query = '', limit = 40): Promise<{
    bodyId: string; worldId: string; query: string; total: number; at: number; memories: MemoryHit[];
  }> => request(`/api/world/body/${encodeURIComponent(bodyId)}/memories?limit=${limit}${query ? `&q=${encodeURIComponent(query)}` : ''}`),
  /**
   * The sheet of one body: the live view plus the records it has worked out.
   * Fetched when a body is selected, because the live feed carries the count and
   * never the list (a mind holds hundreds, and only one sheet is open).
   */
  sheet: (bodyId: string): Promise<{ bodyId: string; worldId: string; at: number; body: BodySheetView }> =>
    request(`/api/world/body/${encodeURIComponent(bodyId)}/sheet`),
  speak: (bodyId: string, words: string, lang: 'it' | 'en'): Promise<SpeakView> =>
    request(`/api/world/body/${encodeURIComponent(bodyId)}/speak`, { method: 'POST', body: JSON.stringify({ words, lang }) }),
  gift: (bodyId: string, kind: 'food' | 'water'): Promise<GiftView> =>
    request(`/api/world/body/${encodeURIComponent(bodyId)}/gift`, { method: 'POST', body: JSON.stringify({ kind }) }),
  player: (): Promise<PlayerView> => request('/api/world/player'),
  // The air of a place, pushed by a hand: a physical perturbation of the same
  // weather the world simulates. `radiusTiles: null` is the whole planet.
  force: (req: { field: ClimateFieldView; delta: number; x: number; y: number; radiusTiles?: number | null; minutes?: number }): Promise<ForceView> =>
    request('/api/world/force', { method: 'POST', body: JSON.stringify(req) }),
  unforce: (id: string): Promise<{ id: string; tick: number }> =>
    request(`/api/world/force/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  // A fall from the sky called by a hand: a place and an energy. The crater, the
  // ejecta, the blast and the fires are derived by the world, never asked for.
  meteor: (req: { x: number; y: number; energyT?: number }): Promise<{
    shift: { id: string };
    crater: { radiusTiles: number; depthM: number; blastRadiusTiles: number };
    fires: Array<{ id: string }>;
    hits: Array<{ bodyId: string; injury: number }>;
  }> => request('/api/world/meteor', { method: 'POST', body: JSON.stringify(req) }),
  // The ground of a place, broken by a hand: a line of it that moves, one side
  // down and the other up. The hand gives the throw and the length; the strike
  // is the grain of the ground, and the act reports the one it took.
  quake: (req: { x: number; y: number; throwM?: number; lengthTiles?: number }): Promise<{
    quake: { x: number; y: number; bearing: number; lengthTiles: number; throwM: number };
    shift: { id: string };
    field: { halfTiles: number; widthTiles: number; fadeTiles: number; throwM: number };
    hits: Array<{ bodyId: string; injury: number }>;
  }> => request('/api/world/quake', { method: 'POST', body: JSON.stringify(req) }),
  // A vent opened by a hand: how much matter comes up, and where. The cone, the
  // summit hollow and the apron are the volume's and the ground's answers.
  erupt: (req: { x: number; y: number; liftedM3?: number }): Promise<{
    eruption: { x: number; y: number; liftedM3: number };
    shift: { id: string };
    field: { coneM: number; coneTiles: number; craterM: number; flowTiles: number; flowX: number; flowY: number };
    fires: Array<{ id: string }>;
    hits: Array<{ bodyId: string; injury: number }>;
  }> => request('/api/world/erupt', { method: 'POST', body: JSON.stringify(req) }),
  // A storm raised by a hand: a strength, a radius and a life. Where it goes is
  // the wind's answer — the act reports the pace the world gave it.
  storm: (req: { x: number; y: number; strength?: number; radiusTiles?: number; minutes?: number }): Promise<{
    storm: { id: string; driftTilesPerHour: number };
    before: { temperature: number; cloud: number; precipitation: number; category: string };
    after: { temperature: number; cloud: number; precipitation: number; category: string };
  }> => request('/api/world/storm', { method: 'POST', body: JSON.stringify(req) }),
  // The ground of a place, moved by a hand: matter leaves a bowl and is laid
  // down downhill. The moved ground is state, and the water and the walk read it.
  ground: (req: {
    x: number; y: number; radiusTiles?: number; depthM?: number; spreadTiles?: number;
    /** The path the hand painted, flat tile pairs: the brush's footprint. */
    stroke?: number[]; brushRadius?: number;
    /** Which of the two brushes: a round one, or one with edges. */
    shape?: 'disc' | 'square';
    /** The verb: it goes down, comes up, is levelled, filled or raked. */
    mode?: 'dig' | 'raise' | 'level' | 'fill' | 'smooth' | 'pour' | 'drain';
    /** How hard a rake takes the relief away, 0..1. */
    strength?: number;
  }): Promise<GroundView> =>
    request('/api/world/ground', { method: 'POST', body: JSON.stringify(req) }),
  unground: (id: string): Promise<{ id: string; tick: number }> =>
    request(`/api/world/ground/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  // The ground of a place set alight: a spark and a place, nothing else. How far
  // it runs is decided by the air and the ground it crosses, minute by minute.
  fire: (req: { x: number; y: number }): Promise<FireLitView> =>
    request('/api/world/fire', { method: 'POST', body: JSON.stringify(req) }),
  unfire: (id: string): Promise<{ id: string; tick: number }> =>
    request(`/api/world/fire/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  // The hand asks the band for work — its only way to build, and only out of an
  // idea the world already holds. What comes back is a **request** standing on
  // the ground, with the plan the earth gave it; whether a body answers it is the
  // band's, and the chronicle says so when the ask is over.
  commission: (req: { x: number; y: number; idea: string }): Promise<{
    order: OrderView;
    plan: { matterKg: number; spanTiles: number; heightM: number };
    tick: number;
  }> => request('/api/world/order', { method: 'POST', body: JSON.stringify(req) }),
  cancelOrder: (id: string): Promise<{ id: string; tick: number }> =>
    request(`/api/world/order/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // The gateway belongs to the deployment, not to one world: these routes answer
  // only to the master admin, and the key is never returned.
  llm: {
    get: (): Promise<LlmPayload> => request('/api/admin/llm'),
    save: (body: Record<string, unknown>): Promise<LlmPayload> =>
      request('/api/admin/llm', { method: 'PUT', body: JSON.stringify(body) }),
    probe: (models?: string[]): Promise<{ results: LlmProbeResult[] }> =>
      request('/api/admin/llm/probe', { method: 'POST', body: JSON.stringify({ models }) }),
    providerModels: (baseUrl: string, apiKey?: string): Promise<{ models: string[]; error: string | null }> =>
      request('/api/admin/llm/provider/models', { method: 'POST', body: JSON.stringify({ baseUrl, apiKey }) }),
    resetHealth: (): Promise<LlmPayload> => request('/api/admin/llm/health/reset', { method: 'POST', body: '{}' }),
    logs: (limit = 40): Promise<{ entries: LlmLogEntry[] }> => request(`/api/admin/llm/logs?limit=${limit}`),
    catalogue: (refresh = false): Promise<LlmCatalogue> =>
      request(`/api/admin/llm/catalogue${refresh ? '?refresh=1' : ''}`),
  },
};

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
