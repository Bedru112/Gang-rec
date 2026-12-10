import { useMemo, useState } from 'react';
import { Check, Download, Palette, Search, Sparkles, Trash2, X } from 'lucide-react';
import {
  BUILTIN_THEME_IDS,
  THEME_CATALOG,
  type ThemePackDefinition,
} from '../data/themesCatalog';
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
  const [tab, setTab] = useState<'store' | 'installed'>('store');
  const [search, setSearch] = useState('');
  const [downloadingId, setDownloadingId] = useState<AppTheme | null>(null);

  const storePacks = useMemo(() => THEME_CATALOG.filter((t) => !t.builtIn), []);
  const installedPacks = useMemo(
    () => THEME_CATALOG.filter((t) => t.builtIn || installedThemes.includes(t.id)),
    [installedThemes]
  );

  const visiblePacks = useMemo(() => {
    const base = tab === 'store' ? storePacks : installedPacks;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (pack) =>
        pack.name.toLowerCase().includes(q) ||
        pack.tagline.toLowerCase().includes(q) ||
        pack.badge.toLowerCase().includes(q) ||
        pack.description.toLowerCase().includes(q)
    );
  }, [installedPacks, search, storePacks, tab]);

  if (!isOpen) return null;

  const handleDownloadAndApply = (pack: ThemePackDefinition) => {
    setDownloadingId(pack.id);
    window.setTimeout(() => {
      onInstallTheme(pack.id, true);
      setDownloadingId(null);
    }, 180);
  };

  const handleExportThemeFile = (pack: ThemePackDefinition) => {
    const data = {
      name: pack.name,
      id: pack.id,
      tagline: pack.tagline,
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
    a.download = `gang-rec-tema-${pack.id}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="themes-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[88dvh] rounded-2xl bg-[#0D0E13] border border-zinc-800 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4 text-purple-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="themes-modal-title"
                className="text-base sm:text-lg font-display font-bold text-white truncate"
              >
                Central de Temas ({THEME_CATALOG.length})
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Baixe pacotes visuais gratuitos e aplique na hora em todo o gang rec.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label="Fechar central de temas"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-zinc-800/80 flex flex-wrap items-center justify-between gap-3">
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
              <span>Baixar temas ({storePacks.length})</span>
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
              <span>Meus temas ({installedPacks.length})</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar tema (ex: Valorant, Ouro...)"
              aria-label="Buscar tema"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {visiblePacks.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-zinc-300">
                Nenhum tema encontrado para "{search.trim()}".
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs text-zinc-400 hover:text-white underline"
              >
                Limpar busca
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visiblePacks.map((pack) => {
                const isInstalled = pack.builtIn || installedThemes.includes(pack.id);
                const isActive = activeTheme === pack.id;
                const isDownloading = downloadingId === pack.id;

                return (
                  <div
                    key={pack.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                      isActive
                        ? 'bg-[#12131A] border-white ring-1 ring-white/30'
                        : 'bg-[#090A0D] border-zinc-800/90 hover:border-zinc-700'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Live miniature theme preview card */}
                      <div
                        className="h-20 rounded-lg p-2.5 flex flex-col justify-between overflow-hidden"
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
                            {pack.badge}
                          </span>
                        </div>
                        <div
                          className="rounded-md px-2 py-1.5 flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: pack.previewSurface,
                            border: `1px solid ${pack.previewBorder}`,
                          }}
                        >
                          <span className="text-[10px] opacity-85 truncate">{pack.tagline}</span>
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: pack.previewAccent }}
                          />
                        </div>
                      </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-display font-semibold text-white truncate">
                        {pack.name}
                      </h3>
                      {isActive && (
                        <span className="text-[11px] font-medium text-emerald-400 shrink-0">
                          Ativo
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {pack.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {!isInstalled ? (
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={() => handleDownloadAndApply(pack)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{isDownloading ? 'Baixando...' : 'Baixar e usar'}</span>
                    </button>
                  ) : isActive ? (
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Em uso</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectTheme(pack.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <span>Aplicar</span>
                    </button>
                  )}

                  {!pack.builtIn && isInstalled && !BUILTIN_THEME_IDS.includes(pack.id) && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleExportThemeFile(pack)}
                        className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                        title={`Salvar arquivo JSON do ${pack.name}`}
                        aria-label={`Baixar arquivo JSON do ${pack.name}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUninstallTheme(pack.id)}
                        className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors shrink-0"
                        title={`Remover ${pack.name}`}
                        aria-label={`Remover ${pack.name}`}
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
