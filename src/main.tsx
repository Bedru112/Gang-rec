import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/ErrorScreen.tsx';
import {LanguageProvider} from './i18n/LanguageContext.tsx';
import './index.css';

if (typeof window !== 'undefined' && window.gangRecDesktop?.isDesktop) {
  const purgeDesktopPwaCache = async () => {
    try {
      const hadController = Boolean(navigator.serviceWorker?.controller);
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if (hadController && !sessionStorage.getItem('gangrec_sw_purged_v1')) {
        sessionStorage.setItem('gangrec_sw_purged_v1', '1');
        window.location.reload();
      }
    } catch {
      // ignore SW/cache cleanup errors
    }
  };
  void purgeDesktopPwaCache();
}

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </LanguageProvider>
);
