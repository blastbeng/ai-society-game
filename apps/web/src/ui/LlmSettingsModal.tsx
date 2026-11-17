import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { dict, type Lang } from '../i18n';
import type { LlmCatalogue, LlmLogEntry, LlmPayload, LlmProbeResult } from '../types';
import { CloseIcon } from './Icons';
import {
  addModel, chainDraft, chainSpec, chainStep, parseGroups, serializeGroups, unknownModels,
  type ChainDraft, type ChainOp,
} from './llm-chain';

/**
 * The model gateway, as its own window.
 *
 * It is deployment-wide configuration, not a world's panel, so it is not a
 * section buried in the Admin drawer: it opens over the game, it says what it
 * is, and it closes without touching the world. Four tabs mirror the four
 * questions an operator actually asks — *where do the models live*, *which
 * endpoints (and keys) do they use*, *in what order are they tried*, *what is
 * broken right now* — and the chains are edited as groups of chips, not as a
 * syntax to remember. A group is shuffled inside itself; the groups are tried
 * in the order they are shown, which is what a fallback chain is.
 */

type Tab = 'gateway' | 'providers' | 'chains' | 'health';

interface LlmModelEdit {
  id: string;
  baseUrl: string;
  /** A key written on the row itself; the panel keeps keys on endpoints. */
  apiKey: string;
  /** Where the request's secret comes from, as the server resolved it. */
  keySource: 'own' | 'gateway' | 'none';
  /** This save removes whatever key the model had. */
  clearKey: boolean;
}
interface LlmHeaderEdit { name: string; value: string }
/** A provider being added: nothing exists on the server until it is saved. */
interface ProviderDraft { key: string; url: string; apiKey: string; picked: string[] }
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

function formFrom(payload: LlmPayload): LlmFormState {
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
    models: config.models.map((model) => ({
      id: model.id,
      baseUrl: model.baseUrl ?? '',
      apiKey: '',
      keySource: model.keySource,
      clearKey: false,
    })),
  };
}

function secondsLeft(until: number): number {
  return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
}

/**
 * What the operator is told when a save is refused.
 *
 * The API answers `{ error: 'INVALID_INPUT', details: ['timeoutMs: Number must
 * be …'] }`, and the code on its own names no field: an admin reading
 * "INVALID_INPUT" over a form of twenty inputs has been told nothing. The
 * details are the message, and the code is only its headline.
 */
function errorText(err: unknown): string {
  const failure = err as { message?: string; body?: { details?: unknown } | null } | null;
  const details = failure?.body?.details;
  const said = typeof details === 'string'
    ? details
    : Array.isArray(details)
      ? details.filter((entry): entry is string => typeof entry === 'string').join(' · ')
      : '';
  const head = failure?.message ?? String(err);
  return said ? `${head}: ${said}` : head;
}

/**
 * A number field, read as the API will read it.
 *
 * The three numbers have documented ranges (the save schema refuses anything
 * outside them). A field the operator cleared or half-typed is not a refusal to
 * show over the form: the value in force is kept, and an out-of-range one is
 * brought back to the documented bound. Silence is better than a save that
 * fails for a digit.
 */
function numberFrom(raw: string, fallback: number, min: number, max: number): number {
  const text = raw.trim();
  const value = Number(text);
  if (!text || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** The ids a chain may name: the shared catalogue first, then every known row. */
function optionsOf(catalogue: LlmCatalogue | null, models: LlmModelEdit[]): string[] {
  const out = new Set<string>(catalogue?.chat ?? []);
  for (const model of models) if (model.id.trim()) out.add(model.id.trim());
  return [...out].sort();
}

/**
 * One chain. A card per group: the order of the cards is the order of fallback,
 * the chips inside a card are interchangeable and shuffled by the client.
 */
function ChainEditor({
  lang, label, hint, value, revision, onChange, options, benched, unknown, onProbe, probing, resultOf,
}: {
  lang: Lang;
  label: string;
  hint: string;
  /** The saved spec, as the form holds it. */
  value: string;
  /** Bumped whenever the server state is re-read: unsaved slots are discarded. */
  revision: number;
  onChange: (next: string) => void;
  options: string[];
  benched: Set<string>;
  unknown: string[];
  onProbe: (id: string) => void;
  /** A question is already on the network: one test at a time. */
  probing: boolean;
  /** The outcome of the last test of an id, so a click answers where it was made. */
  resultOf: (id: string) => LlmProbeResult | null;
}) {
  const t = dict(lang);
  /**
   * The groups are the editor's own, not a reading of `value`.
   *
   * A fallback group is a slot before it is a group: the operator adds it and
   * then puts a model in it, and it is deliberately not saved until it holds
   * one. Re-deriving the groups from `value` on every render — which is what
   * this panel used to do — threw that slot away in the same click that made
   * it, because `serializeGroups` drops empty groups and the spec therefore
   * came back identical. The draft survives the round trip; `value` is only
   * what the form would save, and the editor re-reads it when the server state
   * is replaced (a reload, a save) or when something else edits the chain.
   */
  const [draft, setDraft] = useState<ChainDraft>(() => chainDraft(value));
  const [typed, setTyped] = useState<Record<number, string>>({});
  /** A group shows one way to add at a time: the catalogue list, or free text
   *  (a `provider/*` surface is not always in the list). */
  const [typing, setTyping] = useState<Record<number, boolean>>({});
  /** The spec this editor last wrote into the form: its own echo, not a change. */
  const emitted = useRef(chainSpec(draft));
  const seenRevision = useRef(revision);
  useEffect(() => {
    const forced = seenRevision.current !== revision;
    seenRevision.current = revision;
    if (!forced && value.trim() === emitted.current) return;
    const next = chainDraft(value);
    setDraft(next);
    emitted.current = chainSpec(next);
  }, [value, revision]);
  const shown = draft.groups;
  const commit = (op: ChainOp): void => {
    const next = chainStep(draft, op);
    setDraft(next);
    const spec = chainSpec(next);
    if (spec !== emitted.current) {
      emitted.current = spec;
      onChange(spec);
    }
  };
  const add = (index: number): void => {
    const id = (typed[index] ?? '').trim();
    if (!id) return;
    commit({ kind: 'addModel', group: index, id });
    setTyped((d) => ({ ...d, [index]: '' }));
  };
  return (
    <section className="llm-chain-editor">
      <div className="llm-chain-head">
        <h3>{label}</h3>
        <span className="llm-chain-hint">{hint}</span>
      </div>
      <ol className="llm-groups">
        {shown.map((group, index) => {
          // The id the group would be tested with: its last model, which is the
          // one that would answer when the others before it have not.
          const last = group[group.length - 1] ?? '';
          const tested = last ? resultOf(last) : null;
          return (
            <li className="llm-group-card" key={index}>
              <div className="llm-group-top">
                <span className="llm-group-index mono">{index + 1}</span>
                <span className="llm-group-tag">{index === 0 ? t.llmFirstChoice : t.llmFallback}</span>
                <div className="llm-group-tools">
                  <button className="icon-btn ghost" disabled={index === 0} onClick={() => commit({ kind: 'moveGroup', group: index, delta: -1 })} aria-label={t.llmMoveUp} title={t.llmMoveUp}>↑</button>
                  <button className="icon-btn ghost" disabled={index === shown.length - 1} onClick={() => commit({ kind: 'moveGroup', group: index, delta: 1 })} aria-label={t.llmMoveDown} title={t.llmMoveDown}>↓</button>
                  <button
                    className="icon-btn ghost"
                    disabled={shown.length === 1 && group.length === 0}
                    onClick={() => commit({ kind: 'removeGroup', group: index })}
                    aria-label={t.llmRemoveGroup}
                    title={t.llmRemoveGroup}
                  >
                    ×
                  </button>
                </div>
              </div>
              <div className="llm-group-chips">
                {group.map((id, modelIndex) => (
                  <span
                    className={`llm-chip${id.includes('*') ? ' surface' : ''}${benched.has(id) ? ' benched' : ''}`}
                    key={`${id}-${modelIndex}`}
                    title={benched.has(id) ? `${id} — ${t.llmBenchedFor}` : id}
                  >
                    {id}
                    <button
                      className="llm-chip-x"
                      onClick={() => commit({ kind: 'removeModel', group: index, model: modelIndex })}
                      aria-label={`${t.remove} ${id}`}
                      title={t.remove}
                    >
                      ×
                    </button>
                  </span>
                ))}
                {group.length === 0 ? <span className="llm-group-empty">{t.llmGroupEmpty}</span> : null}
              </div>
              <div className="llm-group-add">
                {typing[index] || options.length === 0 ? (
                  <>
                    <input
                      list="llm-model-options"
                      value={typed[index] ?? ''}
                      onChange={(e) => setTyped((d) => ({ ...d, [index]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(index); } }}
                      placeholder={t.llmAddModelToGroup}
                      aria-label={t.llmAddModelToGroup}
                      spellCheck={false}
                    />
                    <button className="chip" onClick={() => add(index)} disabled={!(typed[index] ?? '').trim()}>{t.add}</button>
                    {options.length ? (
                      <button className="chip" onClick={() => setTyping((s) => ({ ...s, [index]: false }))}>
                        {t.llmPickFromList}
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <select
                      className="llm-group-select"
                      value=""
                      aria-label={t.llmCataloguePick}
                      onChange={(e) => {
                        const id = e.target.value;
                        if (!id) return;
                        commit({ kind: 'addModel', group: index, id });
                        e.target.value = '';
                      }}
                    >
                      <option value="">{t.llmCataloguePick}</option>
                      {options.map((id) => <option key={id} value={id}>{id}</option>)}
                    </select>
                    <button className="chip" onClick={() => setTyping((s) => ({ ...s, [index]: true }))} title={t.llmTypeId}>
                      {t.llmTypeId}
                    </button>
                  </>
                )}
                <button
                  className="chip"
                  onClick={() => onProbe(last)}
                  disabled={!last || probing}
                  title={last || undefined}
                >
                  {t.llmTest}
                </button>
              </div>
              {/* The test answers where it was asked: its result used to appear
                  on another tab, which read as a button that did nothing. */}
              {tested ? (
                <p className={tested.ok ? 'sheet-hint mono' : 'sheet-cause mono'}>
                  {tested.model} · {tested.ok
                    ? `${tested.latencyMs} ms — ${(tested.answer ?? '').slice(0, 120)}`
                    : `${tested.status ?? ''} ${tested.error ?? ''}`.trim()}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <button className="chip" onClick={() => commit({ kind: 'addGroup' })}>+ {t.llmAddGroup}</button>
      <p className="sheet-hint">{t.llmGroupShuffled}</p>
      {unknown.length > 0 ? <p className="sheet-cause">{t.llmUnknownModels}: {unknown.join(', ')}</p> : null}
    </section>
  );
}

/**
 * The ids a provider answered with, as things the operator can click.
 *
 * A provider can serve hundreds of models, so the list is filtered where it is
 * read and only a bounded page is drawn; a model already in the table is shown
 * as chosen, and a second click takes it away. Nothing is added by accident:
 * the table only changes on a click.
 */
function ModelPicker({
  lang, models, isOn, onPick,
}: {
  lang: Lang;
  models: string[];
  isOn: (id: string) => boolean;
  onPick: (id: string) => void;
}) {
  const t = dict(lang);
  const [filter, setFilter] = useState('');
  const needle = filter.trim().toLowerCase();
  const shown = needle ? models.filter((id) => id.toLowerCase().includes(needle)) : models;
  const PAGE = 300;
  return (
    <div className="llm-picker">
      <input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder={t.llmFilter}
        aria-label={t.llmFilter}
        spellCheck={false}
      />
      <div className="llm-picker-list">
        {shown.length === 0 ? <span className="llm-group-empty">{t.llmProviderNoModels}</span> : null}
        {shown.slice(0, PAGE).map((id) => (
          <button
            key={id}
            className={`llm-pick${isOn(id) ? ' on' : ''}`}
            onClick={() => onPick(id)}
            aria-pressed={isOn(id)}
            title={id}
          >
            <span className="llm-pick-box" aria-hidden>{isOn(id) ? '✓' : ''}</span>
            <span className="mono">{id}</span>
          </button>
        ))}
      </div>
      {shown.length > PAGE ? <p className="sheet-hint">{shown.length - PAGE} {t.llmFilterMore}</p> : null}
    </div>
  );
}

export function LlmSettingsModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = dict(lang);
  const [tab, setTab] = useState<Tab>('gateway');
  const [payload, setPayload] = useState<LlmPayload | null>(null);
  const [form, setForm] = useState<LlmFormState | null>(null);
  const [logs, setLogs] = useState<LlmLogEntry[]>([]);
  const [probes, setProbes] = useState<LlmProbeResult[] | null>(null);
  const [catalogue, setCatalogue] = useState<LlmCatalogue | null>(null);
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [providerKey, setProviderKey] = useState<Record<string, string>>({});
  /** Endpoints whose stored key the next save removes, by base URL. */
  const [keyCleared, setKeyCleared] = useState<Record<string, boolean>>({});
  const [discovered, setDiscovered] = useState<Record<string, { models: string[]; error: string | null }>>({});
  const [addDraft, setAddDraft] = useState<Record<string, string>>({});
  /** Providers typed but not yet saved: a card each, with the ids it serves. */
  const [providers, setProviders] = useState<ProviderDraft[]>([]);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  /**
   * How many times the server state has replaced the form.
   *
   * The chain editors keep their own draft — a fallback group exists in the
   * editor before it holds a model, and it is not saved until it does — so they
   * need to be told when what they are looking at is no longer what the server
   * holds. A save, a reload and a health reset all bump this, and the editors
   * discard the slots that were never saved.
   */
  const [revision, setRevision] = useState(0);

  const absorb = (next: LlmPayload): void => {
    setPayload(next);
    setForm(formFrom(next));
    setRevision((r) => r + 1);
  };
  const refreshLogs = (): void => { api.llm.logs(30).then((r) => setLogs(r.entries)).catch(() => undefined); };

  const load = (): void => {
    setBusy('load');
    Promise.all([
      api.llm.get(),
      api.llm.logs(30),
      api.llm.catalogue().catch((err: Error) => ({ models: [], chat: [], vision: [], error: err.message, fetchedAt: null, source: '', warming: false })),
    ])
      .then(([next, lines, list]) => { absorb(next); setLogs(lines.entries); setCatalogue(list); setError(null); })
      .catch((err: Error) => setError(errorText(err)))
      .finally(() => setBusy(null));
  };

  const loadCatalogue = (): void => {
    setBusy('catalogue');
    api.llm.catalogue(true)
      .then(setCatalogue)
      .catch((err: Error) => setError(errorText(err)))
      .finally(() => setBusy(null));
  };

  /**
   * The window opens once and stays open.
   *
   * The effect must not depend on `onClose`: the screen that mounts this window
   * re-renders on every drawn frame (it owns the camera), so an inline callback
   * is a new function sixty times a second. With `onClose` in the dependency
   * list the whole body below ran again that often — a request to
   * `/api/admin/llm` per frame and a `busy` flag toggling under the buttons,
   * which is exactly what made Reload and Save blink. The close callback is read
   * through a ref, so the effect has no dependencies and the buttons have a
   * stable state.
   */
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    loadRef.current();
    // A window over the game keeps the keyboard: Escape closes it, and Tab
    // cycles inside it instead of walking off into the map behind.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') { closeRef.current(); return; }
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const nodes = [...root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      )].filter((node) => node.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 20);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previous;
    };
    // Empty on purpose: see the comment above. The callbacks are refs.
  }, []);

  const patch = (part: Partial<LlmFormState>): void => setForm((f) => (f ? { ...f, ...part } : f));

  const save = (): void => {
    if (!form || !payload) return;
    setBusy('save');
    setNotice(null);
    setError(null);
    api.llm.save({
      baseUrl: form.baseUrl.trim(),
      timeoutMs: numberFrom(form.timeoutMs, payload.config.timeoutMs, 500, 120_000),
      budgetPerMinute: numberFrom(form.budgetPerMinute, payload.config.budgetPerMinute, 1, 600),
      maxTokens: numberFrom(form.maxTokens, payload.config.maxTokens, 32, 4_096),
      jsonMode: form.jsonMode,
      chain: form.chain.trim(),
      fastChain: form.fastChain.trim(),
      visionChain: form.visionChain.trim(),
      headers: Object.fromEntries(form.headers.filter((h) => h.name.trim()).map((h) => [h.name.trim(), h.value])),
      models: form.models.filter((m) => m.id.trim()).map((m) => {
        // One spelling for an endpoint: a trailing slash is not a different
        // provider, and the client would strip it anyway.
        const base = m.baseUrl.trim().replace(/\/+$/, '');
        return {
          id: m.id.trim(),
          ...(base ? { baseUrl: base } : {}),
          ...(m.apiKey ? { apiKey: m.apiKey } : m.clearKey ? { apiKey: '' } : {}),
        };
      }),
      // A key belongs to an endpoint: one entry per provider card the operator
      // touched. A card typed empty *and* cleared removes the stored key; a card
      // left alone is not sent at all and keeps what it has.
      endpoints: Object.entries(providerKey)
        .filter(([url, key]) => url.trim() !== '' && (key.trim() !== '' || keyCleared[url]))
        .map(([url, key]) => ({ baseUrl: url.trim(), ...(key.trim() ? { apiKey: key.trim() } : {}) })),
      ...(form.apiKey ? { apiKey: form.apiKey } : form.clearKey ? { apiKey: '' } : {}),
    })
      .then((next) => { absorb(next); setNotice(t.llmSaved); setProviderKey({}); setKeyCleared({}); refreshLogs(); })
      .catch((err: Error) => setError(errorText(err)))
      .finally(() => setBusy(null));
  };

  const probe = (models?: string[]): void => {
    setBusy('probe');
    setProbes(null);
    api.llm.probe(models)
      .then((r) => { setProbes(r.results); refreshLogs(); })
      .catch((err: Error) => setError(errorText(err)))
      .finally(() => setBusy(null));
  };

  /** What the last test said about one id, so the chain generator can show it. */
  const resultOf = (id: string): LlmProbeResult | null =>
    (id ? probes?.find((result) => result.model === id) ?? null : null);

  const discover = (url: string, key: string): void => {
    setBusy(`discover:${url}`);
    api.llm.providerModels(url, key || undefined)
      .then((r) => setDiscovered((d) => ({ ...d, [url]: r })))
      .catch((err: Error) => setDiscovered((d) => ({ ...d, [url]: { models: [], error: err.message } })))
      .finally(() => setBusy(null));
  };

  const known = catalogue && !catalogue.error
    ? new Set(catalogue.models)
    : catalogue && catalogue.models.length ? new Set(catalogue.models) : null;
  const overridden = new Set(form?.models.filter((m) => m.baseUrl.trim()).map((m) => m.id.trim()) ?? []);
  const unknownIn = (spec: string): string[] => (catalogue?.warming ? [] : unknownModels(spec, known, overridden));

  const benched = new Set(
    Object.entries(payload?.metrics?.models ?? {})
      .filter(([, health]) => secondsLeft(health.blacklistedUntil) > 0)
      .map(([id]) => id),
  );
  const blacklist = Object.entries(payload?.metrics?.models ?? {})
    .filter(([, health]) => health.failures > 0)
    .sort((a, b) => secondsLeft(b[1].blacklistedUntil) - secondsLeft(a[1].blacklistedUntil));

  // One card per baseUrl; the shared gateway is the empty prefix and is not removable.
  const modelGroups: { url: string; rows: { model: LlmModelEdit; index: number }[] }[] = [];
  form?.models.forEach((model, index) => {
    const url = model.baseUrl.trim();
    let group = modelGroups.find((entry) => entry.url === url);
    if (!group) { group = { url, rows: [] }; modelGroups.push(group); }
    group.rows.push({ model, index });
  });
  modelGroups.sort((a, b) => (a.url === '' ? -1 : b.url === '' ? 1 : a.url.localeCompare(b.url)));

  const updateRows = (indices: number[], part: Partial<LlmModelEdit>): void => {
    setForm((f) => (f ? { ...f, models: f.models.map((m, i) => (indices.includes(i) ? { ...m, ...part } : m)) } : f));
  };
  const removeRows = (indices: number[]): void => {
    setForm((f) => (f ? { ...f, models: f.models.filter((_m, i) => !indices.includes(i)) } : f));
  };
  /**
   * A provider is a set of rows that share a base URL. Adding the same id twice
   * on the same endpoint would be two rows for one model, so the row is replaced
   * instead: what the panel shows is what the client will try.
   */
  const addProvider = (url: string, key: string, ids: string[]): void => {
    // An empty URL is the shared gateway: the row inherits the main endpoint
    // instead of pinning a copy of it, so there is exactly one card for it.
    const base = url.trim().replace(/\/+$/, '');
    if (!ids.length) return;
    // A key belongs to the endpoint, not to a row: it is saved once for the
    // provider, and the models added later are addressed with it too.
    if (base && key.trim()) setProviderKey((keys) => ({ ...keys, [base]: key }));
    setForm((f) => (f ? {
      ...f,
      models: [
        ...f.models.filter((m) => !(ids.includes(m.id) && (m.baseUrl.trim().replace(/\/+$/, '') || f.baseUrl.replace(/\/+$/, '')) === (base || f.baseUrl.replace(/\/+$/, '')))),
        ...ids.map((id) => ({
          id,
          baseUrl: base,
          apiKey: '',
          keySource: base ? (key.trim() ? 'own' as const : 'none' as const) : 'gateway' as const,
          clearKey: false,
        })),
      ],
    } : f));
  };

  const newProvider = (): void => setProviders((rows) => [
    ...rows,
    { key: `p${Date.now()}-${rows.length}`, url: 'https://', apiKey: '', picked: [] },
  ]);
  const patchProvider = (key: string, part: Partial<ProviderDraft>): void =>
    setProviders((rows) => rows.map((row) => (row.key === key ? { ...row, ...part } : row)));
  const dropProvider = (key: string): void => setProviders((rows) => rows.filter((row) => row.key !== key));
  /** The typed provider becomes real rows: only then does it exist for the game. */
  const commitDraft = (draft: ProviderDraft): void => {
    addProvider(draft.url, draft.apiKey, draft.picked);
    dropProvider(draft.key);
  };

  const options = optionsOf(catalogue, form?.models ?? []);
  const preview = {
    chain: form ? unknownIn(form.chain) : [],
    fast: form ? unknownIn(form.fastChain) : [],
    vision: form ? unknownIn(form.visionChain) : [],
  };

  return (
    <div
      className="llm-veil"
      role="dialog"
      aria-modal="true"
      aria-label={t.llmTitle}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="llm-modal" ref={dialogRef} tabIndex={-1}>
        <header className="llm-modal-head">
          <div className="llm-modal-titles">
            <div className="eyebrow">{t.llmMasterOnly}</div>
            <h2>{t.llmTitle}</h2>
            <p className="sheet-hint">{t.llmShared}</p>
          </div>
          <button className="icon-btn ghost" onClick={onClose} aria-label={t.close} title={t.close}>
            <CloseIcon />
          </button>
        </header>

        <nav className="llm-tabs" role="tablist" aria-label={t.llmTitle}>
          {([
            ['gateway', t.llmTabGateway],
            ['providers', t.llmTabProviders],
            ['chains', t.llmTabChains],
            ['health', t.llmTabHealth],
          ] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="llm-modal-body">
          {!payload || !form ? (
            <div className="llm-loading">
              {error ? <p className="sheet-cause">{error}</p> : <p className="sheet-hint">{t.authenticating}</p>}
              <button className="chip" onClick={load}>{t.llmReload}</button>
            </div>
          ) : (
            <>
              {tab === 'gateway' ? (
                <>
                  <section className="llm-card">
                    <h3>{t.llmConnection}</h3>
                    <p className="sheet-hint">{t.llmGatewayHint}</p>
                    <div className="field-grid">
                      <label className="field span-2">
                        <span>{t.llmBaseUrl}</span>
                        <input value={form.baseUrl} onChange={(e) => patch({ baseUrl: e.target.value })} spellCheck={false} />
                      </label>
                      <label className="field span-2">
                        <span>{t.llmKey}</span>
                        <input
                          type="password"
                          autoComplete="new-password"
                          placeholder={payload.config.apiKeySet ? `${payload.config.apiKeyMasked} — ${t.llmKeyKeep}` : t.llmNoKey}
                          value={form.apiKey}
                          onChange={(e) => patch({ apiKey: e.target.value, clearKey: false })}
                        />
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
                  </section>

                  <section className="llm-card">
                    <h3>{t.llmPerformance}</h3>
                    <div className="field-grid">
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
                  </section>

                  <section className="llm-card">
                    <h3>{t.llmHeaders}</h3>
                    <div className="llm-fixed-header">
                      <code>Cache-Control: cache</code>
                      <span>{t.llmRequiredHeader}</span>
                    </div>
                    {/* Rows are keyed by position, not by name: a key made of
                        the value being typed remounts the input on every
                        keystroke, and the field loses the cursor. */}
                    {form.headers.map((header, index) => (
                      <div className="llm-header-row" key={index}>
                        <input value={header.name} onChange={(e) => patch({ headers: form.headers.map((h, i) => (i === index ? { ...h, name: e.target.value } : h)) })} placeholder="Header" aria-label="Header" spellCheck={false} />
                        <input value={header.value} onChange={(e) => patch({ headers: form.headers.map((h, i) => (i === index ? { ...h, value: e.target.value } : h)) })} placeholder="value" aria-label="value" spellCheck={false} />
                        <button className="icon-btn ghost" aria-label={t.remove} title={t.remove} onClick={() => patch({ headers: form.headers.filter((_h, i) => i !== index) })}>×</button>
                      </div>
                    ))}
                    <button className="chip" onClick={() => patch({ headers: [...form.headers, { name: '', value: '' }] })}>+ {t.llmAddHeader}</button>
                  </section>
                </>
              ) : null}

              {tab === 'providers' ? (
                <>
                  <p className="sheet-hint">{t.llmProvidersHint}</p>
                  {modelGroups.map((group) => {
                    const main = group.url === '';
                    const indices = group.rows.map((row) => row.index);
                    // The shared gateway is keyed by its own URL, not by the
                    // empty prefix the rows carry: one lookup, two spellings.
                    const url = main ? form.baseUrl : group.url;
                    const pulled = discovered[url];
                    return (
                      <section className="llm-card llm-provider" key={group.url || 'main'}>
                        <div className="llm-provider-head">
                          <div>
                            <h3>{main ? t.llmProviderMain : group.url}</h3>
                            <span className="sheet-hint">{main ? t.llmProviderMainHint : t.llmProviderHint}</span>
                          </div>
                          {!main ? (
                            <button className="chip" onClick={() => removeRows(indices)}>{t.llmRemoveProvider}</button>
                          ) : null}
                        </div>
                        <label className="field">
                          <span>{t.llmProviderUrl}</span>
                          <input
                            value={main ? form.baseUrl : group.url}
                            disabled={main}
                            onChange={(e) => updateRows(indices, { baseUrl: e.target.value })}
                            spellCheck={false}
                            placeholder="https://api.example.com/v1"
                          />
                        </label>
                        {/* The shared gateway's key lives in the Endpoint tab: one
                            key, one place to write it. */}
                        {main ? (
                          <p className="sheet-hint">{t.llmProviderMainKey}</p>
                        ) : (
                          <>
                            <label className="field">
                              <span>{t.llmProviderKey}</span>
                              <input
                                type="password"
                                autoComplete="new-password"
                                value={providerKey[group.url] ?? ''}
                                onChange={(e) => {
                                  const key = e.target.value;
                                  setProviderKey((keys) => ({ ...keys, [group.url]: key }));
                                  setKeyCleared((cleared) => ({ ...cleared, [group.url]: false }));
                                }}
                                // The truth, per endpoint: this host has its own
                                // key, or it is called without one. The gateway's
                                // key is never sent here.
                                placeholder={group.rows.some((row) => row.model.keySource === 'own') ? t.llmKeyOwn : t.llmKeyNone}
                              />
                            </label>
                            {group.rows.some((row) => row.model.keySource === 'own') ? (
                              <button
                                className={`chip ${keyCleared[group.url] ? 'active' : ''}`}
                                onClick={() => {
                                  setProviderKey((keys) => ({ ...keys, [group.url]: '' }));
                                  setKeyCleared((cleared) => ({ ...cleared, [group.url]: !cleared[group.url] }));
                                }}
                              >
                                {t.llmClearKey}
                              </button>
                            ) : null}
                          </>
                        )}
                        <div className="llm-provider-actions">
                          <button
                            className="chip"
                            disabled={busy === `discover:${url}`}
                            onClick={() => discover(url, providerKey[group.url] ?? '')}
                          >
                            {t.llmLoadModels}
                          </button>
                          {pulled ? (
                            pulled.error
                              ? <span className="llm-provider-error">{pulled.error}</span>
                              : <span className="sheet-hint">{pulled.models.length} {t.llmModelsAvailable}</span>
                          ) : null}
                        </div>
                        {pulled && !pulled.error && pulled.models.length ? (
                          <ModelPicker
                            lang={lang}
                            models={pulled.models}
                            isOn={(id) => group.rows.some((row) => row.model.id === id)}
                            onPick={(id) => {
                              const hit = group.rows.find((row) => row.model.id === id);
                              if (hit) removeRows([hit.index]);
                              else addProvider(group.url, providerKey[group.url] ?? '', [id]);
                            }}
                          />
                        ) : null}
                        <div className="llm-provider-models">
                          {group.rows.length === 0 ? <span className="llm-group-empty">{t.llmProviderNoModels}</span> : null}
                          {group.rows.map((row) => (
                            <span className="llm-chip" key={`${row.model.id}-${row.index}`}>
                              {row.model.id}
                              <button className="llm-chip-x" onClick={() => removeRows([row.index])} aria-label={`${t.remove} ${row.model.id}`} title={t.remove}>×</button>
                            </span>
                          ))}
                        </div>
                        <div className="llm-group-add">
                          <input
                            list={`llm-provider-options-${main ? 'main' : encodeURIComponent(group.url)}`}
                            value={addDraft[group.url] ?? ''}
                            onChange={(e) => setAddDraft((d) => ({ ...d, [group.url]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key !== 'Enter') return;
                              e.preventDefault();
                              const id = (addDraft[group.url] ?? '').trim();
                              if (!id) return;
                              addProvider(group.url, providerKey[group.url] ?? '', [id]);
                              setAddDraft((d) => ({ ...d, [group.url]: '' }));
                            }}
                            placeholder={t.llmAddModelToProvider}
                            aria-label={t.llmAddModelToProvider}
                            spellCheck={false}
                          />
                          <datalist id={`llm-provider-options-${main ? 'main' : encodeURIComponent(group.url)}`}>
                            {(pulled?.models ?? []).map((id) => <option key={id} value={id} />)}
                          </datalist>
                          <button
                            className="chip"
                            disabled={!(addDraft[group.url] ?? '').trim()}
                            onClick={() => {
                              const id = (addDraft[group.url] ?? '').trim();
                              if (!id) return;
                              addProvider(group.url, providerKey[group.url] ?? '', [id]);
                              setAddDraft((d) => ({ ...d, [group.url]: '' }));
                            }}
                          >
                            {t.add}
                          </button>
                        </div>
                      </section>
                    );
                  })}
                  {providers.map((draft) => {
                    const pulled = discovered[draft.url];
                    const valid = /^https?:\/\/[^\s/]+/i.test(draft.url.trim());
                    return (
                      <section className="llm-card llm-provider draft" key={draft.key}>
                        <div className="llm-provider-head">
                          <div>
                            <h3>{t.llmNewProvider}</h3>
                            <span className="sheet-hint">{t.llmNewProviderHint}</span>
                          </div>
                          <button className="chip" onClick={() => dropProvider(draft.key)}>{t.cancel}</button>
                        </div>
                        <div className="field-grid">
                          <label className="field span-2">
                            <span>{t.llmProviderUrl}</span>
                            <input
                              value={draft.url}
                              onChange={(e) => patchProvider(draft.key, { url: e.target.value })}
                              placeholder="https://api.example.com/v1"
                              spellCheck={false}
                            />
                          </label>
                          <label className="field span-2">
                            <span>{t.llmProviderKey}</span>
                            <input
                              type="password"
                              autoComplete="new-password"
                              value={draft.apiKey}
                              onChange={(e) => patchProvider(draft.key, { apiKey: e.target.value })}
                              placeholder={t.llmNoKey}
                            />
                          </label>
                        </div>
                        <div className="llm-provider-actions">
                          <button
                            className="chip"
                            disabled={!valid || busy === `discover:${draft.url}`}
                            onClick={() => discover(draft.url, draft.apiKey)}
                          >
                            {t.llmLoadModels}
                          </button>
                          {pulled ? (
                            pulled.error
                              ? <span className="llm-provider-error">{pulled.error}</span>
                              : <span className="sheet-hint">{pulled.models.length} {t.llmModelsAvailable}</span>
                          ) : null}
                        </div>
                        {pulled && !pulled.error && pulled.models.length ? (
                          <ModelPicker
                            lang={lang}
                            models={pulled.models}
                            isOn={(id) => draft.picked.includes(id)}
                            onPick={(id) => patchProvider(draft.key, {
                              picked: draft.picked.includes(id)
                                ? draft.picked.filter((one) => one !== id)
                                : [...draft.picked, id],
                            })}
                          />
                        ) : null}
                        <div className="llm-provider-foot">
                          <span className="sheet-hint">{draft.picked.length} {t.llmSelected}</span>
                          <button
                            className="wide-btn"
                            disabled={!valid || draft.picked.length === 0}
                            onClick={() => { commitDraft(draft); }}
                          >
                            {t.llmAddSelected}
                          </button>
                        </div>
                      </section>
                    );
                  })}
                  <button className="chip" onClick={newProvider}>+ {t.llmAddProvider}</button>
                </>
              ) : null}

              {tab === 'chains' ? (
                <>
                  <p className="sheet-hint">{t.llmChainLegend}</p>
                  <p className="sheet-hint">{t.llmSurfaceLegend}</p>
                  <div className="llm-chains-grid">
                    <ChainEditor
                      lang={lang}
                      label={t.llmChain}
                      hint={t.llmChainHint}
                      value={form.chain}
                      revision={revision}
                      onChange={(next) => patch({ chain: next })}
                      options={options}
                      benched={benched}
                      unknown={preview.chain}
                      onProbe={(id) => probe([id])}
                      probing={busy === 'probe'}
                      resultOf={resultOf}
                    />
                    <ChainEditor
                      lang={lang}
                      label={t.llmFastChain}
                      hint={t.llmFastChainHint}
                      value={form.fastChain}
                      revision={revision}
                      onChange={(next) => patch({ fastChain: next })}
                      options={options}
                      benched={benched}
                      unknown={preview.fast}
                      onProbe={(id) => probe([id])}
                      probing={busy === 'probe'}
                      resultOf={resultOf}
                    />
                    <ChainEditor
                      lang={lang}
                      label={t.llmVisionChain}
                      hint={t.llmVisionChainHint}
                      value={form.visionChain}
                      revision={revision}
                      onChange={(next) => patch({ visionChain: next })}
                      options={catalogue?.vision ?? options}
                      benched={benched}
                      unknown={preview.vision}
                      onProbe={(id) => probe([id])}
                      probing={busy === 'probe'}
                      resultOf={resultOf}
                    />
                  </div>
                  <datalist id="llm-model-options">
                    {options.map((id) => <option key={id} value={id} />)}
                  </datalist>
                  <button
                    className="chip"
                    onClick={() => {
                      const defaults = payload.metrics?.defaults;
                      if (!defaults) return;
                      // A deployment with no client reports no defaults at all;
                      // restoring them would empty a chain and the server would
                      // (rightly) refuse the save. What is there is kept.
                      patch({
                        chain: defaults.chain || form.chain,
                        fastChain: defaults.fastChain || form.fastChain,
                        visionChain: defaults.visionChain || form.visionChain,
                      });
                      setNotice(t.llmRestored);
                    }}
                  >
                    {t.llmRestoreDefaults}
                  </button>
                </>
              ) : null}

              {tab === 'health' ? (
                <>
                  <div className="stat-grid two mono">
                    <div className="stat"><div className="stat-label">{t.llmState}</div><div className="stat-value">{payload.metrics.enabled ? t.llmOn : t.llmOff}</div></div>
                    <div className="stat"><div className="stat-label">{t.llmBreaker}</div><div className="stat-value">{payload.metrics.breaker}</div></div>
                    <div className="stat"><div className="stat-label">{t.llmOk}</div><div className="stat-value">{payload.metrics.ok}</div></div>
                    <div className="stat"><div className="stat-label">{t.llmFailed}</div><div className="stat-value">{payload.metrics.failed}</div></div>
                    <div className="stat"><div className="stat-label">{t.llmBudget}</div><div className="stat-value">{payload.metrics.budgetWindow}/{payload.config.budgetPerMinute}</div></div>
                    <div className="stat"><div className="stat-label">{t.llmScope}</div><div className="stat-value">{payload.scope.worlds}</div></div>
                  </div>
                  {(payload.metrics.refusedSurfaces ?? []).map((refusal) => (
                    <p className="sheet-cause" key={refusal.surface}>
                      {refusal.surface}/* — {t.llmRefusedSurface} ({refusal.reason}, {Math.max(0, Math.ceil((refusal.until - Date.now()) / 1000))}s)
                    </p>
                  ))}
                  {(payload.metrics.unfit ?? []).map((entry) => (
                    <p className="sheet-cause" key={`unfit-${entry.id}`}>
                      {entry.id} — {t.llmUnfit} ({entry.reason}, {Math.max(0, Math.ceil((entry.until - Date.now()) / 1000))}s)
                    </p>
                  ))}
                  {payload.metrics.lastError ? <p className="sheet-cause">{t.willLastError}: {payload.metrics.lastError}</p> : null}
                  {payload.metrics.catalogue?.error ? <p className="sheet-cause">{t.llmCatalogueError}: {payload.metrics.catalogue.error}</p> : null}

                  <div className="llm-actions">
                    <button className="chip" onClick={() => probe()} disabled={!!busy}>{t.llmProbeAll}</button>
                    <button className="chip" onClick={loadCatalogue} disabled={!!busy}>{t.llmCatalogueRefresh}</button>
                    <button
                      className="chip"
                      disabled={!!busy}
                      onClick={() => { setBusy('reset'); api.llm.resetHealth().then(absorb).catch((err: Error) => setError(errorText(err))).finally(() => setBusy(null)); }}
                    >
                      {t.llmResetHealth}
                    </button>
                  </div>

                  <section className="llm-card">
                    <h3>{t.llmBlacklist}</h3>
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
                            <span className="mono">{health.failures} {t.llmFailures}{health.strikes ? ` · ${health.strikes}×` : ''}</span>
                            {health.reason ? <span className="llm-blacklist-reason">{health.reason}</span> : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {probes ? (
                    <section className="llm-card">
                      <h3>{t.llmProbeAll}</h3>
                      <div className="llm-probes">
                        {probes.map((result) => (
                          <div className={`llm-probe ${result.ok ? 'ok' : 'bad'}`} key={result.model}>
                            <span className="llm-probe-model mono">{result.model}</span>
                            <span className="llm-probe-latency mono">{result.latencyMs} ms</span>
                            <span className="llm-probe-text">{result.ok ? result.answer : `${result.status ?? ''} ${result.error ?? ''}`}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  <section className="llm-card">
                    <h3>{t.llmCatalogue}</h3>
                    {catalogue ? (
                      catalogue.error && !catalogue.models.length ? (
                        <p className="sheet-cause">{t.llmCatalogueError}: {catalogue.error}</p>
                      ) : (
                        <>
                          <p className="sheet-hint mono">
                            {t.llmSource} {catalogue.source} — {catalogue.models.length} {t.llmModelsAvailable}
                            {` · ${catalogue.chat.length} ${t.llmChatModels}`}
                            {` · ${catalogue.vision.length} ${t.llmVisionModels}`}
                            {catalogue.warming ? ` · ${t.llmCatalogueWarming}` : ''}
                          </p>
                          <div className="llm-catalogue">
                            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t.llmFilter} aria-label={t.llmFilter} spellCheck={false} />
                            <select
                              onChange={(e) => {
                                const id = e.target.value;
                                if (!id) return;
                                const groups = parseGroups(form.chain);
                                const next = groups.length
                                  ? addModel(groups, groups.length - 1, id)
                                  : [[id]];
                                patch({ chain: serializeGroups(next) });
                                e.target.value = '';
                              }}
                              aria-label={t.llmCataloguePick}
                            >
                              <option value="">{t.llmCataloguePick}</option>
                              {(catalogue.models ?? [])
                                .filter((id) => !filter.trim() || id.toLowerCase().includes(filter.trim().toLowerCase()))
                                .map((id) => <option key={id} value={id}>{id}</option>)}
                            </select>
                          </div>
                          <p className="sheet-hint">{t.llmCataloguePickHint}</p>
                        </>
                      )
                    ) : null}
                  </section>

                  <section className="llm-card">
                    <h3>{t.llmLlogs}</h3>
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
                              {/* An answer needs no reason: only a failure, or a
                                  line served from the cache, says anything. */}
                              {entry.ok
                                ? (entry.via === 'cache' ? t.llmFromCache : '')
                                : (entry.reason ?? entry.status ?? entry.via)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              ) : null}

              {error ? <p className="sheet-cause" role="alert">{error}</p> : null}
              {notice ? <p className="sheet-hint" role="status">{notice}</p> : null}
            </>
          )}
        </div>

        <footer className="llm-modal-foot">
          <div className="llm-foot-state">
            <span className={`llm-dot ${payload?.metrics.enabled ? 'ok' : 'off'}`} />
            {payload ? `${payload.metrics.enabled ? t.llmOn : t.llmOff} · ${payload.metrics.breaker} · ${payload.metrics.budgetWindow}/${payload.config.budgetPerMinute} ${t.llmBudget}` : t.authenticating}
          </div>
          <div className="llm-foot-actions">
            <button className="chip" onClick={load} disabled={!!busy}>{t.llmReload}</button>
            <button className="wide-btn" onClick={save} disabled={!!busy || !form}>{busy === 'save' ? t.llmSaving : t.llmSave}</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
