import { Cpu, Moon, Palette, Sun } from 'lucide-react';
import { BUILTIN_THEME_IDS, getThemeDefinition } from '../data/themesCatalog';
import type { AppTheme } from '../types/room';

interface ThemeSwitcherProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  onOpenThemesStore?: () => void;
  compact?: boolean;
  layout?: 'horizontal' | 'sidebar';
}

const QUICK_OPTIONS: Array<{
  value: AppTheme;
  label: string;
  title: string;
}> = [
  { value: 'dark', label: 'Escuro', title: 'Modo escuro padrão' },
  { value: 'light', label: 'Claro', title: 'Modo claro' },
  { value: 'cyber', label: 'Cyber', title: 'Modo cyber neon' },
];

export function ThemeSwitcher({
  theme,
  onChangeTheme,
  onOpenThemesStore,
  compact = false,
  layout = 'horizontal',
}: ThemeSwitcherProps) {
  const isCustomThemeActive = !BUILTIN_THEME_IDS.includes(theme);
  const activeDef = getThemeDefinition(theme);

  if (layout === 'sidebar') {
    return (
      <div className="space-y-2 w-full">
        <div
          role="group"
          aria-label="Selecionar tema visual"
          className="gang-theme-switcher grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#070709] border border-zinc-800/90 w-full"
        >
          {QUICK_OPTIONS.map((opt) => {
            const active = theme === opt.value;
            const Icon =
              opt.value === 'light' ? Sun : opt.value === 'cyber' ? Cpu : Moon;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeTheme(opt.value)}
                aria-pressed={active}
                aria-label={opt.title}
                title={opt.title}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'gang-theme-btn-active bg-white text-black shadow-sm font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {onOpenThemesStore && (
          <button
            type="button"
            onClick={onOpenThemesStore}
            title="Abrir loja de temas (40 temas disponíveis)"
            aria-label="Abrir central de temas"
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
              isCustomThemeActive
                ? 'bg-white text-black border-white font-semibold'
                : 'bg-[#070709] border-zinc-800/90 text-zinc-300 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isCustomThemeActive ? activeDef.name : 'Mais temas'}
              </span>
            </span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                isCustomThemeActive
                  ? 'bg-black/15 text-black'
                  : 'bg-zinc-900 text-zinc-400'
              }`}
            >
              40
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
        aria-label="Selecionar tema visual"
        className="gang-theme-switcher inline-flex items-center p-0.5 rounded-xl bg-[#0D0E13] border border-zinc-800 shrink-0"
      >
        {QUICK_OPTIONS.map((opt) => {
          const active = theme === opt.value;
          const Icon =
            opt.value === 'light' ? Sun : opt.value === 'cyber' ? Cpu : Moon;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeTheme(opt.value)}
              aria-pressed={active}
              aria-label={opt.title}
              title={opt.title}
              className={`inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                compact ? 'px-2 py-1' : 'px-2.5 py-1'
              } ${
                active
                  ? 'gang-theme-btn-active bg-white text-black shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className={compact ? 'hidden xl:inline' : 'hidden sm:inline'}>
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>

      {onOpenThemesStore && (
        <button
          type="button"
          onClick={onOpenThemesStore}
          title="Abrir loja de temas (40 temas disponíveis)"
          aria-label="Abrir central de temas"
          className={`inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
          } ${
            isCustomThemeActive
              ? 'bg-white text-black border-white'
              : 'bg-[#0D0E13] border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5 shrink-0" />
          <span className={compact ? 'hidden md:inline' : 'inline'}>
            {isCustomThemeActive ? activeDef.name : 'Temas'}
          </span>
        </button>
      )}
    </div>
  );
}
