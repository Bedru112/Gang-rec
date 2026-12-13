import { Cpu, Moon, Palette, Sun } from 'lucide-react';
import {
  BUILTIN_THEME_IDS,
  getLocalizedThemeText,
  getThemeDefinition,
  THEME_CATALOG,
} from '../data/themesCatalog';
import { useI18n, type TranslationKey } from '../i18n/LanguageContext';
import type { AnyAppTheme, AppTheme, CustomThemeDefinition } from '../types/room';

interface ThemeSwitcherProps {
  theme: AnyAppTheme;
  customThemes?: CustomThemeDefinition[];
  onChangeTheme: (theme: AnyAppTheme) => void;
  onOpenThemesStore?: () => void;
  compact?: boolean;
  layout?: 'horizontal' | 'sidebar';
}

const QUICK_OPTIONS: Array<{
  value: AppTheme;
  labelKey: TranslationKey;
  titleKey: TranslationKey;
}> = [
  { value: 'dark', labelKey: 'theme.dark', titleKey: 'theme.darkTitle' },
  { value: 'light', labelKey: 'theme.light', titleKey: 'theme.lightTitle' },
  { value: 'cyber', labelKey: 'theme.cyber', titleKey: 'theme.cyberTitle' },
];

export function ThemeSwitcher({
  theme,
  customThemes = [],
  onChangeTheme,
  onOpenThemesStore,
  compact = false,
  layout = 'horizontal',
}: ThemeSwitcherProps) {
  const { language, t } = useI18n();
  const isSpecialThemeActive = !BUILTIN_THEME_IDS.includes(theme as AppTheme);
  const activeDef = getThemeDefinition(theme, customThemes);
  const activeLocalized = getLocalizedThemeText(activeDef, language);
  const totalCount = THEME_CATALOG.length + customThemes.length;

  if (layout === 'sidebar') {
    return (
      <div className="space-y-1.5 w-full">
        <div
          role="group"
          aria-label={t('theme.selectAria')}
          className="gang-theme-switcher grid grid-cols-3 gap-0.5 p-0.5 rounded-md bg-[#070709] border border-zinc-800 w-full"
        >
          {QUICK_OPTIONS.map((opt) => {
            const active = theme === opt.value;
            const Icon =
              opt.value === 'light' ? Sun : opt.value === 'cyber' ? Cpu : Moon;
            const label = t(opt.labelKey);
            const title = t(opt.titleKey);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeTheme(opt.value)}
                aria-pressed={active}
                aria-label={title}
                title={title}
                className={`inline-flex items-center justify-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'gang-theme-btn-active bg-white text-black font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {onOpenThemesStore && (
          <button
            type="button"
            onClick={onOpenThemesStore}
            title={t('theme.openStoreTitle')}
            aria-label={t('theme.openStoreAria')}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
              isSpecialThemeActive
                ? 'bg-white text-black border-white font-semibold'
                : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isSpecialThemeActive ? activeLocalized.name : t('theme.moreThemes')}
              </span>
            </span>
            <span
              className={`text-[11px] font-mono shrink-0 ${
                isSpecialThemeActive ? 'text-black/70' : 'text-zinc-500'
              }`}
            >
              {totalCount}
            </span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <div
        role="group"
        aria-label={t('theme.selectAria')}
        className="gang-theme-switcher inline-flex items-center p-0.5 rounded-md bg-[#0D0E13] border border-zinc-800 shrink-0"
      >
        {QUICK_OPTIONS.map((opt) => {
          const active = theme === opt.value;
          const Icon =
            opt.value === 'light' ? Sun : opt.value === 'cyber' ? Cpu : Moon;
          const label = t(opt.labelKey);
          const title = t(opt.titleKey);
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeTheme(opt.value)}
              aria-pressed={active}
              aria-label={title}
              title={title}
              className={`inline-flex items-center gap-1 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap ${
                compact ? 'px-2 py-1' : 'px-2.5 py-1'
              } ${
                active
                  ? 'gang-theme-btn-active bg-white text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className={compact ? 'hidden xl:inline' : 'hidden sm:inline'}>
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {onOpenThemesStore && (
        <button
          type="button"
          onClick={onOpenThemesStore}
          title={t('theme.openStoreTitle')}
          aria-label={t('theme.openStoreAria')}
          className={`inline-flex items-center gap-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-2 py-1' : 'px-2.5 py-1'
          } ${
            isSpecialThemeActive
              ? 'bg-white text-black border-white'
              : 'bg-[#0D0E13] border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5 shrink-0" />
          <span className={compact ? 'hidden md:inline' : 'inline'}>
            {isSpecialThemeActive ? activeLocalized.name : t('theme.themes')}
          </span>
        </button>
      )}
    </div>
  );
}
