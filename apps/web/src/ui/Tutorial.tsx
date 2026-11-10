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
          <span><kbd>drag</kbd> pan</span>
          <span><kbd>scroll</kbd> zoom</span>
          <span><kbd>2×</kbd> center</span>
          <span><kbd>Home</kbd> spawn</span>
        </div>
      </div>
      <button className="primary-btn" onClick={onClose}>{t.gotIt}</button>
    </div>
  );
}
