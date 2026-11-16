/**
 * Verification harness for the window an empty world shows (not shipped, not
 * imported by the game): it mounts `ExtinctPrompt` alone, with the shipped
 * stylesheet and a dead band, so the layout can be photographed at 1600×1000 and
 * 390×844 without a WebGL map or a world that has really lost everybody.
 *
 *   ?lang=en         the English copy instead of the Italian
 *   ?guest=1         a viewer who may not begin another world (the owner's act)
 *   ?alive=1         a world with people: the harness must render nothing
 */
import { createRoot } from 'react-dom/client';
import { ExtinctPrompt } from '../src/ui/ExtinctPrompt';
import '../src/styles.css';
import type { BodyView, PublicWorld } from '../src/types';

const params = new URLSearchParams(location.search);
const lang = (params.get('lang') === 'en' ? 'en' : 'it') as 'it' | 'en';

const dead: BodyView[] = Array.from({ length: 18 }, (_, i) => ({
  id: `harness-${i}`,
  name: null,
  alive: params.has('alive'),
  cause: params.has('alive') ? null : 'hypothermia',
  ageYears: 6 + i * 2.4,
  x: 0, y: 0, level: 0,
} as unknown as BodyView));

const world = { id: 'society', name: 'society', seed: 1234, tick: 59_040, speed: 1, paused: false } as unknown as PublicWorld;

const root = document.getElementById('root')!;
createRoot(root).render(
  <div className="app">
    <div className="map-wrap" style={{ background: 'linear-gradient(160deg, #10202c, #0b141d)' }} />
    <div className="ui">
      <ExtinctPrompt
        bodies={dead}
        world={world}
        lang={lang}
        day={41}
        year={1}
        canReset={!params.has('guest')}
        onChanged={() => {}}
      />
    </div>
  </div>,
);
