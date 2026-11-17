/**
 * Verification harness for the storm form (not shipped, not imported by the
 * game): it mounts the same `StormForm` the world menu opens, with the shipped
 * stylesheet, a real seed and a real minute, so the words, the numbers and the
 * touch targets can be photographed at 1600×1000 and 390×844 without a WebGL
 * map or an act that would change a world.
 *
 *   ?lang=en         the English copy instead of the Italian
 *   ?minute=59040    the simulated minute the preview reads
 */
import { createRoot } from 'react-dom/client';
import { StormForm } from '../src/ui/ActPanels';
import '../src/styles.css';

const params = new URLSearchParams(location.search);
const lang = (params.get('lang') === 'en' ? 'en' : 'it') as 'it' | 'en';
const minute = Number(params.get('minute') ?? 59_040);

createRoot(document.getElementById('root')!).render(
  <div className="app">
    <div className="map-wrap" style={{ background: 'linear-gradient(160deg, #10202c, #0b141d)' }} />
    <div className="ui">
      <div className="world-menu world-menu-wide" style={{ left: 24, top: 24 }} data-ais-menu>
        <div className="menu-head">
          <div className="menu-titles">
            <div className="menu-title">{lang === 'it' ? 'Solleva una tempesta' : 'Raise a storm'}</div>
            <div className="menu-sub">1204, 2398</div>
          </div>
        </div>
        <StormForm
          lang={lang}
          seed={1234}
          point={{ x: 1204, y: 2398 }}
          minute={minute}
          forcings={[]}
          onChanged={() => {}}
          onDone={() => {}}
          onPreview={() => {}}
        />
      </div>
    </div>
  </div>,
);
