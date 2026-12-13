import { RefreshCw, X } from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';

interface AppUpdateBannerProps {
  visible: boolean;
  onRestartToUpdate: () => void;
  onDismiss?: () => void;
  compact?: boolean;
}

export function AppUpdateBanner({
  visible,
  onRestartToUpdate,
  onDismiss,
  compact = false,
}: AppUpdateBannerProps) {
  const { t } = useI18n();

  if (!visible) return null;

  return (
    <div
      role="status"
      className={`rounded-xl bg-emerald-950/85 border border-emerald-500/45 text-emerald-100 flex flex-wrap items-center justify-between gap-3 shadow-lg ${
        compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <RefreshCw className="w-4 h-4 text-emerald-400 shrink-0" />
        <span className="font-medium leading-snug">{t('app.updateAvailableBanner')}</span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onRestartToUpdate}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-400 hover:bg-emerald-300 text-black text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t('app.restartToUpdate')}</span>
        </button>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="p-1 rounded-md text-emerald-300 hover:text-white hover:bg-emerald-900/60 transition-colors shrink-0"
            aria-label={t('common.close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
