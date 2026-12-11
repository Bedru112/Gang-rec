import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {AppErrorBoundary} from './components/ErrorScreen.tsx';
import {LanguageProvider} from './i18n/LanguageContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </LanguageProvider>
);
