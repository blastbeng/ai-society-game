/**
 * Verification harness for the conversation window (not shipped, not imported by
 * the game): it mounts `NpcChat` alone, with the shipped stylesheet and canned
 * transcripts, so the layout can be photographed and measured at 1600×1000 and
 * 390×844 without a WebGL map or a running world behind it.
 */
import { createRoot } from 'react-dom/client';
import { NpcChat } from '../src/ui/NpcChat';
import '../src/styles.css';
import type { BodyView, ExchangeView } from '../src/types';

const transcript: ExchangeView[] = [
  { tick: 1180, said: 'C’è acqua qui vicino?', answer: 'L’acqua è giù, oltre le pietre. Ci vado quando il sole è basso.', via: 'network', model: 'harness' },
  { tick: 1184, said: 'Come stai?', answer: 'Ho freddo alle mani. Il vento viene da nord anche stamattina.', via: 'network', model: 'harness' },
  { tick: 1190, said: 'Sei solo?', answer: 'No. Due dormono sotto il riparo, uno è andato a cercare radici.', via: 'fallback', model: null },
  { tick: 1400, said: 'Hai trovato da mangiare?', answer: 'Poco. Le bacche sono finite e le tracce portano verso la valle.', via: 'network', model: 'harness' },
  { tick: 1406, said: 'Posso darti qualcosa.', answer: 'Se hai acqua, la prendo. Il resto lo lascio a chi ha più fame.', via: 'network', model: 'harness' },
];

const body = {
  id: 'body-3f9a-1187', name: 'Elvi', x: 12, y: -4, level: 4, sex: 'female', ageYears: 34.6,
  heightM: 1.66, massKg: 61, action: 'forage', alive: true, cause: null,
  energy: 0.42, water: 0.28, warmth: 0.51, fatigue: 0.62, health: 0.94, injury: 0.05,
  aware: [], bonds: [], distress: 0.4, fear: 0.2, knows: 3, techniques: [], techniqueCount: 0,
} as unknown as BodyView;

const params = new URLSearchParams(location.search);
const exchanges: ExchangeView[] = params.has('empty') ? [] : transcript;

const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
const real = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = String(typeof input === 'string' ? input : (input as Request).url);
  if (url.includes('/conversation')) return json({ bodyId: body.id, exchanges });
  if (url.endsWith('/speak')) return json({ bodyId: body.id, said: 'Sei al sicuro?', answer: 'Stanotte sì. Il fuoco è basso, ma il vento è caduto.', via: 'network', model: 'harness', tick: 1412, reason: null });
  if (url.endsWith('/gift')) return json({ bodyId: body.id, kind: 'water', absorbed: 1.5, unit: 'l', tick: 1412, energy: 0.42, water: 0.6 });
  if (url.endsWith('/force')) return json({ forcing: { id: 'air-1', field: 'temperature', delta: 6, x: 12, y: -4, radiusTiles: 4, from: 1412, until: 1442, by: 'harness' }, before: { temperature: 12, cloud: 0.2, precipitation: 0, category: 'clear' }, after: { temperature: 18, cloud: 0.2, precipitation: 0, category: 'clear' } });
  return real(input as RequestInfo, init);
};

const lang = (params.get('lang') === 'en' ? 'en' : 'it') as 'it' | 'en';

/*
 * A keyboard, simulated. A phone does not resize the layout when the keyboard
 * opens: it resizes the visual viewport, which is what the window follows. The
 * real object cannot be moved from a page, so `?keyboard=544` installs one whose
 * height `__setKeyboard` reports — the same `resize` event the browser sends —
 * and the harness then measures whether the composer is still in sight.
 */
if (params.has('keyboard')) {
  const handlers = new Set<() => void>();
  const fake = {
    width: window.innerWidth,
    height: (() => { const h = Number(params.get('keyboard')); return h > 100 ? h : window.innerHeight; })(),
    offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1,
    addEventListener: (type: string, fn: () => void) => { if (type === 'resize' || type === 'scroll') handlers.add(fn); },
    removeEventListener: (_type: string, fn: () => void) => { handlers.delete(fn); },
  };
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
  (window as unknown as { __setKeyboard: (h: number) => void }).__setKeyboard = (h: number) => {
    fake.height = h;
    for (const fn of handlers) fn();
  };
}
createRoot(document.getElementById('root')!).render(
  <div className="app">
    <div className="map-wrap" style={{ background: '#12202f' }}>
      <div className="map-body-sheet map-npc-chat">
        <NpcChat
          lang={lang}
          body={body}
          following
          onFollow={() => {}}
          onClose={() => {}}
          onDetails={() => {}}
          onAnswer={() => {}}
          onGift={() => {}}
          onChanged={() => {}}
        />
      </div>
    </div>
  </div>,
);
