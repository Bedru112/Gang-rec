import { Cpu, Moon, Sun } from 'lucide-react';
import type { AppTheme } from '../types/room';

interface ThemeSwitcherProps {
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  compact?: boolean;
}

const THEME_OPTIONS: Array<{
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
  compact = false,
}: ThemeSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Selecionar tema visual"
      className="gang-theme-switcher inline-flex items-center p-0.5 rounded-xl bg-[#0D0E13] border border-zinc-800 shrink-0"
    >
      {THEME_OPTIONS.map((opt) => {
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
  );
}
