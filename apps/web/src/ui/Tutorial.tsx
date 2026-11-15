import { dict, type Lang } from '../i18n';

export function Tutorial({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const t = dict(lang);
  return (
    <div className="tutorial" role="dialog" aria-label={t.tutorialTitle}>
      <div className="tutorial-mark">✦</div>
      <div>
        <div className="tutorial-title">{t.tutorialTitle}</div>
        <p>{t.tutorialBody}</p>
        <div className="tutorial-keys">
          <span><kbd>drag</kbd> {t.kbdPan}</span>
          <span><kbd>scroll</kbd> {t.kbdZoom}</span>
          <span><kbd>2×</kbd> {t.kbdCenter}</span>
          <span><kbd>Home</kbd> {t.kbdSpawn}</span>
          {/* The hand is the fifth gesture, and the one a new player cannot
              guess: the world is acted on where it is pointed at. */}
          <span><kbd>{t.kbdRightClick}</kbd> {t.kbdAct}</span>
        </div>
      </div>
      <button className="primary-btn" onClick={onClose}>{t.gotIt}</button>
    </div>
  );
}
