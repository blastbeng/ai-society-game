import { createRoot } from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './ui/ErrorBoundary';

const root = document.getElementById('root');
// The last line of defence: whatever throws below this point is shown as one
// sentence with a reload, instead of leaving a black page where the world was.
// There is no language context above `<App/>`, so the browser's own preference
// decides the wording — the same two languages the rest of the interface has.
const italian = (() => {
  try {
    const stored = localStorage.getItem('ais.lang');
    if (stored) return stored === 'it';
  } catch { /* private mode */ }
  return (navigator.language || '').toLowerCase().startsWith('it');
})();
if (root) {
  createRoot(root).render(
    <ErrorBoundary
      title={italian ? 'Qualcosa è fallito in questa interfaccia' : 'Something failed in this interface'}
      hint={italian
        ? 'Il mondo continua a girare sul server. Ricarica per tornare a vederlo.'
        : 'The world is still running on the server. Reload to come back to it.'}
      retry={italian ? 'Ricarica' : 'Reload'}
      onRetry={() => window.location.reload()}
    >
      <App />
    </ErrorBoundary>,
  );
}
