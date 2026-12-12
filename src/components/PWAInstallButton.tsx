import { useState } from 'react';
import { Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../i18n/LanguageContext';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t } = useI18n();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs sm:text-sm font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
        title={t('pwa.installTitle')}
      >
        <Download className="w-4 h-4" />
        <span>{t('pwa.installApp')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-100 text-xs sm:text-sm font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>{t('pwa.installApp')}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-lg bg-[#0D0E13] border border-zinc-800 p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/REC_preview_rev_1_6d6be4fe.png"
                  alt="gang rec app icon"
                  width={40}
                  height={40}
                  decoding="async"
                  className="w-10 h-10 rounded-md object-cover"
                />
                <h3 className="text-base font-display font-semibold text-white">
                  {t('pwa.iosTitle')}
                </h3>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed space-y-1">
                <span className="block">{t('pwa.iosStep1')}</span>
                <span className="block">{t('pwa.iosStep2')}</span>
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-md bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors"
              >
                {t('common.understood')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useI18n();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-zinc-950 border border-amber-500/40 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg">
      <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" />
      <span>{t('pwa.offline')}</span>
    </div>
  );
}
