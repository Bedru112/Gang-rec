import { Cpu, Moon, Palette, Sun } from 'lucide-react';
import { BUILTIN_THEME_IDS, getThemeDefinition } from '../data/themesCatalog';
import type { AppTheme } from '../types/room';

interface ThemeSwitcherProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  onOpenThemesStore?: () => void;
  compact?: boolean;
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
}: ThemeSwitcherProps) {
  const isCustomThemeActive = !BUILTIN_THEME_IDS.includes(theme);
  const activeDef = getThemeDefinition(theme);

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
          title="Abrir aba de baixar temas (Rosa, Jogos, CS2, Azul, Natal, GANG, Vermelho, Laranja, GTA VI)"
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
