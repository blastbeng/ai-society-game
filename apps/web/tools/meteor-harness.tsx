/**
 * Verification harness for the fall form (not shipped, not imported by the game):
 * it mounts the same `MeteorForm` the world menu opens, with the shipped
 * stylesheet, so the words and the numbers can be photographed at 1600×1000 and
 * 390×844 without a WebGL map and without striking a world.
 *
 *   ?lang=en         the English copy instead of the Italian
 */
import { createRoot } from 'react-dom/client';
import { MeteorForm } from '../src/ui/ActPanels';
import '../src/styles.css';

const params = new URLSearchParams(location.search);
const lang = (params.get('lang') === 'en' ? 'en' : 'it') as 'it' | 'en';

createRoot(document.getElementById('root')!).render(
  <div className="app">
    <div className="map-wrap" style={{ background: 'linear-gradient(160deg, #10202c, #0b141d)' }} />
    <div className="ui">
      <div className="world-menu world-menu-wide" style={{ left: 24, top: 24 }} data-ais-menu>
        <div className="menu-head">
          <div className="menu-titles">
            <div className="menu-title">{lang === 'it' ? 'Una caduta dal cielo' : 'A fall from the sky'}</div>
            <div className="menu-sub">1204, 2398</div>
          </div>
        </div>
        <MeteorForm
          lang={lang}
          seed={1234}
          point={{ x: 1204, y: 2398 }}
          minute={59_040}
          onChanged={() => {}}
          onDone={() => {}}
          onPreview={() => {}}
        />
      </div>
    </div>
  </div>,
);
