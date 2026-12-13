import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Lock,
  Palette,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import {
  BUILTIN_THEME_IDS,
  customThemeToPackDefinition,
  getContrastingInkColor,
  getLocalizedThemeText,
  THEME_CATALOG,
  type ThemePackDefinition,
} from '../data/themesCatalog';
import type { CustomThemeDraftInput } from '../hooks/useAppTheme';
import { useI18n } from '../i18n/LanguageContext';
import {
  isCustomThemeId,
  type AnyAppTheme,
  type AppTheme,
  type CustomThemeDefinition,
  type CustomThemeId,
} from '../types/room';

interface BetaThemeGrantRow {
  userCode: string;
  nick: string;
  avatar?: string | null;
  canCreateThemes?: boolean;
}

interface ThemesModalProps {
  isOpen: boolean;
  activeTheme: AnyAppTheme;
  installedThemes: AnyAppTheme[];
  customThemes: CustomThemeDefinition[];
  canCreateThemes: boolean;
  isAppOwner: boolean;
  userCode: string;
  authToken?: string | null;
  onClose: () => void;
  onSelectTheme: (theme: AnyAppTheme) => void;
  onInstallTheme: (theme: AnyAppTheme, applyImmediately?: boolean) => void;
  onUninstallTheme: (theme: AnyAppTheme) => void;
  onSaveCustomTheme: (draft: CustomThemeDraftInput) => CustomThemeDefinition;
  onDeleteCustomTheme: (id: CustomThemeId) => void;
  onNotice?: (message: string) => void;
}

const STUDIO_PRESETS: Array<{
  label: string;
  isLight: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  accent: string;
}> = [
  {
    label: 'Obsidian Cyan',
    isLight: false,
    bg: '#080b12',
    surface: '#111726',
    border: '#24324d',
    text: '#f0f7ff',
    accent: '#22d3ee',
  },
  {
    label: 'Midnight Crimson',
    isLight: false,
    bg: '#10070b',
    surface: '#1c0d14',
    border: '#421d2d',
    text: '#fff1f2',
    accent: '#fb7185',
  },
  {
    label: 'Paper Clean',
    isLight: true,
    bg: '#f2f5f9',
    surface: '#ffffff',
    border: '#cbd5e1',
    text: '#0f172a',
    accent: '#2563eb',
  },
];

function sanitizeHexInput(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  return fallback;
}

export function ThemesModal({
  isOpen,
  activeTheme,
  installedThemes,
  customThemes,
  canCreateThemes,
  isAppOwner,
  userCode,
  authToken = null,
  onClose,
  onSelectTheme,
  onInstallTheme,
  onUninstallTheme,
  onSaveCustomTheme,
  onDeleteCustomTheme,
  onNotice,
}: ThemesModalProps) {
  const { language, t } = useI18n();
  const [tab, setTab] = useState<'store' | 'installed' | 'create'>('store');
  const [search, setSearch] = useState('');
  const [downloadingId, setDownloadingId] = useState<AnyAppTheme | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Custom theme studio state
  const [editingId, setEditingId] = useState<CustomThemeId | undefined>(undefined);
  const [draftName, setDraftName] = useState('Meu Tema');
  const [draftBadge, setDraftBadge] = useState('Beta');
  const [draftTagline, setDraftTagline] = useState('Paleta personalizada');
  const [draftIsLight, setDraftIsLight] = useState(false);
  const [draftBg, setDraftBg] = useState('#080b12');
  const [draftSurface, setDraftSurface] = useState('#111726');
  const [draftBorder, setDraftBorder] = useState('#24324d');
  const [draftText, setDraftText] = useState('#f0f7ff');
  const [draftAccent, setDraftAccent] = useState('#22d3ee');

  // Developer Beta unlock controls
  const [grants, setGrants] = useState<BetaThemeGrantRow[]>([]);
  const [loadingGrants, setLoadingGrants] = useState(false);
  const [grantCodeInput, setGrantCodeInput] = useState('');
  const [submittingGrant, setSubmittingGrant] = useState(false);
  const [grantStatusMsg, setGrantStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const hasBetaCreatorAccess = canCreateThemes || isAppOwner;

  const customPacks = useMemo(
    () => customThemes.map((item) => customThemeToPackDefinition(item)),
    [customThemes]
  );

  const storePacks = useMemo(() => THEME_CATALOG.filter((item) => !item.builtIn), []);

  const installedPacks = useMemo(() => {
    const builtInAndInstalled = THEME_CATALOG.filter(
      (item) => item.builtIn || installedThemes.includes(item.id)
    );
    return [...customPacks, ...builtInAndInstalled];
  }, [customPacks, installedThemes]);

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

  const fetchBetaGrants = useCallback(async () => {
    if (!isAppOwner) return;
    setLoadingGrants(true);
    try {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/owner/beta-themes', {
        credentials: 'include',
        headers,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        users?: BetaThemeGrantRow[];
        grants?: BetaThemeGrantRow[];
      };
      const rows = Array.isArray(data.users)
        ? data.users
        : Array.isArray(data.grants)
          ? data.grants
          : [];
      setGrants(rows);
    } catch {
      // ignore
    } finally {
      setLoadingGrants(false);
    }
  }, [authToken, isAppOwner]);

  useEffect(() => {
    if (isOpen && tab === 'create' && isAppOwner) {
      void fetchBetaGrants();
    }
  }, [fetchBetaGrants, isAppOwner, isOpen, tab]);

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
    a.download = `gang-rec-theme-${pack.id.replace(/[^a-zA-Z0-9_-]/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyUserCode = async () => {
    if (!userCode) return;
    try {
      await navigator.clipboard.writeText(userCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const resetStudioToNew = () => {
    setEditingId(undefined);
    setDraftName('Meu Tema');
    setDraftBadge('Beta');
    setDraftTagline('Paleta personalizada');
    setDraftIsLight(false);
    setDraftBg('#080b12');
    setDraftSurface('#111726');
    setDraftBorder('#24324d');
    setDraftText('#f0f7ff');
    setDraftAccent('#22d3ee');
  };

  const loadCustomThemeForEdit = (custom: CustomThemeDefinition) => {
    setEditingId(custom.id);
    setDraftName(custom.name);
    setDraftBadge(custom.badge);
    setDraftTagline(custom.tagline);
    setDraftIsLight(custom.isLight);
    setDraftBg(custom.bg);
    setDraftSurface(custom.surface);
    setDraftBorder(custom.border);
    setDraftText(custom.text);
    setDraftAccent(custom.accent);
    setTab('create');
  };

  const handleApplyStudioPreset = (preset: (typeof STUDIO_PRESETS)[number]) => {
    setDraftIsLight(preset.isLight);
    setDraftBg(preset.bg);
    setDraftSurface(preset.surface);
    setDraftBorder(preset.border);
    setDraftText(preset.text);
    setDraftAccent(preset.accent);
  };

  const handleSaveCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasBetaCreatorAccess) return;
    const saved = onSaveCustomTheme({
      id: editingId,
      name: draftName.trim() || 'Meu Tema',
      badge: draftBadge.trim() || t('themes.customBadgeDefault'),
      tagline: draftTagline.trim() || 'Paleta personalizada',
      isLight: draftIsLight,
      bg: sanitizeHexInput(draftBg, draftIsLight ? '#f4f6fa' : '#080b12'),
      surface: sanitizeHexInput(draftSurface, draftIsLight ? '#ffffff' : '#111726'),
      border: sanitizeHexInput(draftBorder, draftIsLight ? '#cbd5e1' : '#24324d'),
      text: sanitizeHexInput(draftText, draftIsLight ? '#0f172a' : '#f0f7ff'),
      accent: sanitizeHexInput(draftAccent, '#22d3ee'),
    });
    setEditingId(saved.id);
    onNotice?.(t('themes.betaSavedNotice', { name: saved.name }));
  };

  const handleDeveloperToggleGrant = async (targetCode: string, enabled: boolean) => {
    const cleanCode = targetCode.trim().toUpperCase();
    if (!cleanCode || !isAppOwner) return;
    setSubmittingGrant(true);
    setGrantStatusMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/owner/beta-themes', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ targetUserCode: cleanCode, enabled }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            error?: string;
            userCode?: string;
            nick?: string;
            canCreateThemes?: boolean;
          }
        | null;
      if (!res.ok || !data?.ok) {
        setGrantStatusMsg({
          type: 'error',
          text: data?.error || t('themes.devErrorFallback'),
        });
        return;
      }
      const resolvedCode = data.userCode || cleanCode;
      setGrants((prev) => {
        if (enabled) {
          const without = prev.filter((item) => item.userCode !== resolvedCode);
          return [
            {
              userCode: resolvedCode,
              nick: data.nick || resolvedCode,
              canCreateThemes: true,
            },
            ...without,
          ];
        }
        return prev.filter((item) => item.userCode !== resolvedCode);
      });
      if (enabled) {
        setGrantCodeInput('');
      }
      setGrantStatusMsg({
        type: 'success',
        text: enabled
          ? t('themes.devGrantedSuccess', { code: resolvedCode })
          : t('themes.devRevokedSuccess', { code: resolvedCode }),
      });
      void fetchBetaGrants();
    } catch {
      setGrantStatusMsg({
        type: 'error',
        text: t('themes.devErrorFallback'),
      });
    } finally {
      setSubmittingGrant(false);
    }
  };

  const previewButtonInk = getContrastingInkColor(draftAccent);

  const colorFields: Array<{
    key: string;
    label: string;
    value: string;
    setter: (v: string) => void;
  }> = [
    { key: 'bg', label: t('themes.betaColorBg'), value: draftBg, setter: setDraftBg },
    {
      key: 'surface',
      label: t('themes.betaColorSurface'),
      value: draftSurface,
      setter: setDraftSurface,
    },
    {
      key: 'border',
      label: t('themes.betaColorBorder'),
      value: draftBorder,
      setter: setDraftBorder,
    },
    { key: 'text', label: t('themes.betaColorText'), value: draftText, setter: setDraftText },
    {
      key: 'accent',
      label: t('themes.betaColorAccent'),
      value: draftAccent,
      setter: setDraftAccent,
    },
  ];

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
                {t('themes.title', { count: THEME_CATALOG.length + customThemes.length })}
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
          <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('store')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === 'installed'
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('themes.tabInstalled', { count: installedPacks.length })}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === 'create'
                  ? 'border-white text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              {hasBetaCreatorAccess ? (
                <Wand2 className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span>{t('themes.tabCreateBeta')}</span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide bg-amber-500/20 text-amber-300 border border-amber-500/35">
                {t('themes.betaBadge')}
              </span>
            </button>
          </div>

          {tab !== 'create' && (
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
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'create' ? (
            <div className="space-y-5">
              {!hasBetaCreatorAccess ? (
                <div className="rounded-lg bg-[#090A0D] border border-zinc-800 p-6 max-w-lg mx-auto text-center space-y-4">
                  <div className="w-11 h-11 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5 text-amber-400" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2">
                      <h3 className="text-base font-display font-bold text-white">
                        {t('themes.betaLockedTitle')}
                      </h3>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                        {t('themes.betaBadge')}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {t('themes.betaLockedDesc')}
                    </p>
                  </div>

                  {userCode && (
                    <div className="rounded-md bg-zinc-950 border border-zinc-800 p-3 space-y-2">
                      <div className="text-[11px] text-zinc-400">
                        {t('themes.betaYourCodeLabel')}
                      </div>
                      <div className="flex items-center justify-center gap-2">
                        <span className="font-mono text-xs font-semibold text-white px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800">
                          {userCode}
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyUserCode}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition-colors"
                        >
                          {copiedCode ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>{t('common.copied')}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{t('themes.betaCopyCode')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  <form
                    onSubmit={handleSaveCustomSubmit}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-5 rounded-lg bg-[#090A0D] border border-zinc-800 p-4 sm:p-5"
                  >
                    <div className="lg:col-span-7 space-y-4">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-display font-bold text-white">
                              {t('themes.betaCreatorTitle')}
                            </h3>
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                              {t('themes.betaBadge')}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 mt-0.5">
                            {t('themes.betaCreatorSubtitle')}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] text-zinc-500">
                            {t('themes.betaPresetsLabel')}:
                          </span>
                          {STUDIO_PRESETS.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => handleApplyStudioPreset(preset)}
                              className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2 space-y-1">
                          <label
                            htmlFor="beta-theme-name"
                            className="block text-[11px] font-medium text-zinc-300"
                          >
                            {t('themes.betaNameLabel')}
                          </label>
                          <input
                            id="beta-theme-name"
                            type="text"
                            value={draftName}
                            onChange={(e) => setDraftName(e.target.value.slice(0, 28))}
                            maxLength={28}
                            placeholder={t('themes.betaNamePlaceholder')}
                            className="w-full px-3 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="beta-theme-badge"
                            className="block text-[11px] font-medium text-zinc-300"
                          >
                            {t('themes.betaBadgeLabel')}
                          </label>
                          <input
                            id="beta-theme-badge"
                            type="text"
                            value={draftBadge}
                            onChange={(e) => setDraftBadge(e.target.value.slice(0, 14))}
                            maxLength={14}
                            placeholder={t('themes.betaBadgePlaceholder')}
                            className="w-full px-3 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                        <div className="sm:col-span-2 space-y-1">
                          <label
                            htmlFor="beta-theme-tagline"
                            className="block text-[11px] font-medium text-zinc-300"
                          >
                            {t('themes.betaTaglineLabel')}
                          </label>
                          <input
                            id="beta-theme-tagline"
                            type="text"
                            value={draftTagline}
                            onChange={(e) => setDraftTagline(e.target.value.slice(0, 40))}
                            maxLength={40}
                            placeholder={t('themes.betaTaglinePlaceholder')}
                            className="w-full px-3 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-zinc-300">
                            {t('themes.betaBaseModeLabel')}
                          </div>
                          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-zinc-950 border border-zinc-800">
                            <button
                              type="button"
                              onClick={() => setDraftIsLight(false)}
                              className={`py-1 rounded text-xs font-medium transition-colors ${
                                !draftIsLight
                                  ? 'bg-white text-black font-semibold'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {t('themes.betaModeDark')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDraftIsLight(true)}
                              className={`py-1 rounded text-xs font-medium transition-colors ${
                                draftIsLight
                                  ? 'bg-white text-black font-semibold'
                                  : 'text-zinc-400 hover:text-white'
                              }`}
                            >
                              {t('themes.betaModeLight')}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {colorFields.map((field) => (
                          <div
                            key={field.key}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-zinc-950 border border-zinc-800"
                          >
                            <label
                              htmlFor={`beta-color-${field.key}`}
                              className="text-xs text-zinc-300 truncate"
                            >
                              {field.label}
                            </label>
                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                id={`beta-color-${field.key}`}
                                type="color"
                                value={sanitizeHexInput(field.value, '#000000')}
                                onChange={(e) => field.setter(e.target.value)}
                                className="w-7 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
                              />
                              <input
                                type="text"
                                value={field.value}
                                onChange={(e) => field.setter(e.target.value.slice(0, 7))}
                                maxLength={7}
                                aria-label={`${field.label} hex`}
                                className="w-[72px] px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-zinc-600"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="lg:col-span-5 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="text-[11px] font-medium text-zinc-400">
                          {t('themes.betaPreviewLabel')}
                        </div>
                        <div
                          className="rounded-lg p-4 space-y-3"
                          style={{
                            backgroundColor: draftBg,
                            border: `1px solid ${draftBorder}`,
                            color: draftText,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold tracking-tight">gang rec</span>
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-semibold"
                              style={{
                                backgroundColor: draftAccent,
                                color: previewButtonInk,
                              }}
                            >
                              {draftBadge.trim() || t('themes.betaBadge')}
                            </span>
                          </div>

                          <div
                            className="rounded-md p-3 space-y-2"
                            style={{
                              backgroundColor: draftSurface,
                              border: `1px solid ${draftBorder}`,
                            }}
                          >
                            <div className="text-sm font-display font-bold truncate">
                              {draftName.trim() || 'Meu Tema'}
                            </div>
                            <div className="text-[11px] opacity-80 truncate">
                              {draftTagline.trim() || 'Paleta personalizada'}
                            </div>
                            <div className="pt-1 flex items-center gap-2">
                              <span
                                className="px-3 py-1 rounded text-[11px] font-semibold"
                                style={{
                                  backgroundColor: draftAccent,
                                  color: previewButtonInk,
                                }}
                              >
                                {t('themes.betaSampleButton')}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {editingId
                              ? t('themes.betaUpdateAndApply')
                              : t('themes.betaSaveAndApply')}
                          </span>
                        </button>
                        {editingId && (
                          <button
                            type="button"
                            onClick={resetStudioToNew}
                            className="px-3 py-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                          >
                            {t('themes.betaCancelEdit')}
                          </button>
                        )}
                      </div>
                    </div>
                  </form>

                  {customThemes.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-semibold text-zinc-300">
                        {t('themes.betaSavedThemesTitle', {
                          count: customThemes.length,
                          max: 12,
                        })}
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {customThemes.map((custom) => {
                          const isActive = activeTheme === custom.id;
                          return (
                            <div
                              key={custom.id}
                              className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 ${
                                isActive
                                  ? 'bg-[#12131A] border-white'
                                  : 'bg-[#090A0D] border-zinc-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-white truncate">
                                    {custom.name}
                                  </div>
                                  <div className="text-[11px] text-zinc-400 truncate">
                                    {custom.tagline}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/20"
                                    style={{ backgroundColor: custom.bg }}
                                  />
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/20"
                                    style={{ backgroundColor: custom.accent }}
                                  />
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onSelectTheme(custom.id)}
                                  className={`flex-1 py-1.5 px-2.5 rounded text-xs font-semibold transition-colors ${
                                    isActive
                                      ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300'
                                      : 'bg-zinc-800 hover:bg-zinc-700 text-white'
                                  }`}
                                >
                                  {isActive ? t('themes.inUse') : t('themes.apply')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => loadCustomThemeForEdit(custom)}
                                  className="p-1.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                                  title={t('themes.editCustomTitle', { name: custom.name })}
                                  aria-label={t('themes.editCustomTitle', { name: custom.name })}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteCustomTheme(custom.id)}
                                  className="p-1.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-red-400 hover:bg-zinc-800 transition-colors"
                                  title={t('themes.removeTitle', { name: custom.name })}
                                  aria-label={t('themes.removeTitle', { name: custom.name })}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {isAppOwner && (
                <div className="rounded-lg bg-[#090A0D] border border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <h4 className="text-xs sm:text-sm font-semibold text-white">
                          {t('themes.devPanelTitle')}
                        </h4>
                        <p className="text-[11px] text-zinc-400">
                          {t('themes.devPanelDesc')}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void fetchBetaGrants()}
                      disabled={loadingGrants}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${loadingGrants ? 'animate-spin' : ''}`}
                      />
                      <span>{t('themes.devRefreshBtn')}</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={grantCodeInput}
                      onChange={(e) => setGrantCodeInput(e.target.value.toUpperCase().slice(0, 24))}
                      placeholder={t('themes.devCodePlaceholder')}
                      className="flex-1 min-w-0 px-3 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={submittingGrant || !grantCodeInput.trim()}
                        onClick={() => void handleDeveloperToggleGrant(grantCodeInput, true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 disabled:opacity-40 transition-colors"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>{t('themes.devGrantBtn')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={submittingGrant || !grantCodeInput.trim()}
                        onClick={() => void handleDeveloperToggleGrant(grantCodeInput, false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-red-300 hover:bg-red-950/50 disabled:opacity-40 transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>{t('themes.devRevokeBtn')}</span>
                      </button>
                    </div>
                  </div>

                  {grantStatusMsg && (
                    <div
                      className={`px-3 py-2 rounded text-xs border ${
                        grantStatusMsg.type === 'success'
                          ? 'bg-emerald-950/40 border-emerald-700/50 text-emerald-300'
                          : 'bg-red-950/40 border-red-800/60 text-red-300'
                      }`}
                    >
                      {grantStatusMsg.text}
                    </div>
                  )}

                  {grants.length === 0 ? (
                    <p className="text-[11px] text-zinc-500">
                      {t('themes.devEmptyGrants')}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {grants.map((g) => (
                        <div
                          key={g.userCode}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-zinc-950 border border-zinc-800"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {g.nick}
                            </div>
                            <div className="text-[11px] font-mono text-zinc-400 truncate">
                              {g.userCode}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={submittingGrant}
                            onClick={() => void handleDeveloperToggleGrant(g.userCode, false)}
                            className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-red-300 hover:bg-red-950/50 transition-colors shrink-0"
                          >
                            {t('themes.devRevokeBtn')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : visiblePacks.length === 0 ? (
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
                const isCustom = Boolean(pack.isCustom) || isCustomThemeId(pack.id);
                const isInstalled =
                  pack.builtIn || isCustom || installedThemes.includes(pack.id);
                const isActive = activeTheme === pack.id;
                const isDownloading = downloadingId === pack.id;
                const loc = getLocalizedThemeText(pack, language);
                const matchingCustom = isCustom
                  ? customThemes.find((c) => c.id === pack.id)
                  : undefined;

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
                          <span>
                            {isDownloading ? t('themes.downloading') : t('themes.downloadAndUse')}
                          </span>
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

                      {!pack.builtIn &&
                        isInstalled &&
                        !BUILTIN_THEME_IDS.includes(pack.id as AppTheme) && (
                          <>
                            {matchingCustom && hasBetaCreatorAccess && (
                              <button
                                type="button"
                                onClick={() => loadCustomThemeForEdit(matchingCustom)}
                                className="p-2 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
                                title={t('themes.editCustomTitle', { name: loc.name })}
                                aria-label={t('themes.editCustomTitle', { name: loc.name })}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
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
                              onClick={() =>
                                isCustomThemeId(pack.id)
                                  ? onDeleteCustomTheme(pack.id)
                                  : onUninstallTheme(pack.id)
                              }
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
