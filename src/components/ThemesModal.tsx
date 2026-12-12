import { useMemo, useState } from 'react';
import { Check, Download, Palette, Search, Sparkles, Trash2, X } from 'lucide-react';
import {
  BUILTIN_THEME_IDS,
  getLocalizedThemeText,
  THEME_CATALOG,
  type ThemePackDefinition,
} from '../data/themesCatalog';
import { useI18n } from '../i18n/LanguageContext';
import type { AppTheme } from '../types/room';

interface ThemesModalProps {
  isOpen: boolean;
  activeTheme: AppTheme;
  installedThemes: AppTheme[];
  onClose: () => void;
  onSelectTheme: (theme: AppTheme) => void;
  onInstallTheme: (theme: AppTheme, applyImmediately?: boolean) => void;
  onUninstallTheme: (theme: AppTheme) => void;
}

export function ThemesModal({
  isOpen,
  activeTheme,
  installedThemes,
  onClose,
  onSelectTheme,
  onInstallTheme,
  onUninstallTheme,
}: ThemesModalProps) {
  const { language, t } = useI18n();
  const [tab, setTab] = useState<'store' | 'installed'>('store');
  const [search, setSearch] = useState('');
  const [downloadingId, setDownloadingId] = useState<AppTheme | null>(null);

  const storePacks = useMemo(() => THEME_CATALOG.filter((item) => !item.builtIn), []);
  const installedPacks = useMemo(
    () => THEME_CATALOG.filter((item) => item.builtIn || installedThemes.includes(item.id)),
    [installedThemes]
  );

  const visiblePacks = useMemo(() => {
    const base = tab === 'store' ? storePacks : installedPacks;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((pack) => {
      const loc = getLocalizedThemeText(pack, language);
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.tagline.toLowerCase().includes(q) ||
        loc.badge.toLowerCase().includes(q) ||
        loc.description.toLowerCase().includes(q) ||
        pack.name.toLowerCase().includes(q)
      );
    });
  }, [installedPacks, language, search, storePacks, tab]);

  if (!isOpen) return null;

  const handleDownloadAndApply = (pack: ThemePackDefinition) => {
    setDownloadingId(pack.id);
    window.setTimeout(() => {
      onInstallTheme(pack.id, true);
      setDownloadingId(null);
    }, 180);
  };

  const handleExportThemeFile = (pack: ThemePackDefinition) => {
    const loc = getLocalizedThemeText(pack, language);
    const data = {
      name: loc.name,
      id: pack.id,
      tagline: loc.tagline,
      palette: {
        background: pack.previewBg,
        surface: pack.previewSurface,
        accent: pack.previewAccent,
        border: pack.previewBorder,
        text: pack.previewText,
      },
      app: 'gang rec',
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gang-rec-theme-${pack.id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="themes-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88dvh] rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-800/80 bg-[#0A0B0F] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4 text-zinc-200" />
            </div>
            <div className="min-w-0">
              <h2
                id="themes-modal-title"
                className="text-base sm:text-lg font-display font-bold text-white truncate"
              >
                {t('themes.title', { count: THEME_CATALOG.length })}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {t('themes.subtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label={t('themes.closeAria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-zinc-800/80 bg-[#070709] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('store')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === 'store'
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('themes.tabStore', { count: storePacks.length })}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('installed')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === 'installed'
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('themes.tabInstalled', { count: installedPacks.length })}</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('themes.searchPlaceholder')}
              aria-label={t('themes.searchAria')}
              className="w-full pl-8 pr-3 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {visiblePacks.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-300">
                {t('themes.noResults', { query: search.trim() })}
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs text-zinc-400 hover:text-white underline"
              >
                {t('themes.clearSearch')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visiblePacks.map((pack) => {
                const isInstalled = pack.builtIn || installedThemes.includes(pack.id);
                const isActive = activeTheme === pack.id;
                const isDownloading = downloadingId === pack.id;
                const loc = getLocalizedThemeText(pack, language);

                return (
                  <div
                    key={pack.id}
                    className={`rounded-lg border p-4 flex flex-col justify-between gap-4 transition-colors ${
                      isActive
                        ? 'bg-[#12131A] border-white'
                        : 'bg-[#090A0D] border-zinc-800/90 hover:border-zinc-700'
                    }`}
                  >
                    <div className="space-y-3">
                      <div
                        className="h-20 rounded-md p-2.5 flex flex-col justify-between overflow-hidden"
                        style={{
                          backgroundColor: pack.previewBg,
                          border: `1px solid ${pack.previewBorder}`,
                          color: pack.previewText,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold tracking-tight">gang rec</span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[9px] font-semibold"
                            style={{
                              backgroundColor: pack.previewAccent,
                              color: pack.badgeTextColor,
                            }}
                          >
                            {loc.badge}
                          </span>
                        </div>
                        <div
                          className="rounded px-2 py-1.5 flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: pack.previewSurface,
                            border: `1px solid ${pack.previewBorder}`,
                          }}
                        >
                          <span className="text-[10px] opacity-85 truncate">{loc.tagline}</span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: pack.previewAccent }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-display font-semibold text-white truncate">
                            {loc.name}
                          </h3>
                          {isActive && (
                            <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                              {t('themes.active')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          {loc.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {!isInstalled ? (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleDownloadAndApply(pack)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>{isDownloading ? t('themes.downloading') : t('themes.downloadAndUse')}</span>
                        </button>
                      ) : isActive ? (
                        <button
                          type="button"
                          onClick={onClose}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('themes.inUse')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectTheme(pack.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <span>{t('themes.apply')}</span>
                        </button>
                      )}

                      {!pack.builtIn && isInstalled && !BUILTIN_THEME_IDS.includes(pack.id) && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleExportThemeFile(pack)}
                            className="p-2 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                            title={t('themes.exportJsonTitle', { name: loc.name })}
                            aria-label={t('themes.exportJsonTitle', { name: loc.name })}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUninstallTheme(pack.id)}
                            className="p-2 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors shrink-0"
                            title={t('themes.removeTitle', { name: loc.name })}
                            aria-label={t('themes.removeTitle', { name: loc.name })}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
