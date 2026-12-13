import { useI18n, type TranslationKey } from '../i18n/LanguageContext';
import type { NameEffect } from '../types/room';
import { getNameEffectClassName } from './OwnerName';

const BASIC_EFFECTS: Array<{ id: NameEffect; labelKey: TranslationKey }> = [
  { id: 'none', labelKey: 'lobby.effectSolid' },
  { id: 'glow', labelKey: 'lobby.effectGlow' },
];

const RAINBOW_EFFECTS: Array<{ id: NameEffect; labelKey: TranslationKey }> = [
  { id: 'rainbow', labelKey: 'lobby.effectRainbowClassic' },
  { id: 'rainbow-pastel', labelKey: 'lobby.effectRainbowPastel' },
  { id: 'rainbow-neon', labelKey: 'lobby.effectRainbowNeon' },
  { id: 'rainbow-fire', labelKey: 'lobby.effectRainbowFire' },
];

const GRADIENT_EFFECTS: Array<{ id: NameEffect; labelKey: TranslationKey }> = [
  { id: 'gradient-sunset', labelKey: 'lobby.effectGradSunset' },
  { id: 'gradient-ocean', labelKey: 'lobby.effectGradOcean' },
  { id: 'gradient-aurora', labelKey: 'lobby.effectGradAurora' },
  { id: 'gradient-cyber', labelKey: 'lobby.effectGradCyber' },
  { id: 'gradient-gold', labelKey: 'lobby.effectGradGold' },
  { id: 'gradient-crimson', labelKey: 'lobby.effectGradCrimson' },
];

export function getNameEffectDisplayLabel(
  effect: NameEffect,
  t: (key: TranslationKey) => string
): string {
  const all = [...BASIC_EFFECTS, ...RAINBOW_EFFECTS, ...GRADIENT_EFFECTS];
  const found = all.find((item) => item.id === effect);
  return found ? t(found.labelKey) : t('lobby.effectSolid');
}

interface NameEffectPickerProps {
  value: NameEffect;
  onChange: (next: NameEffect) => void;
}

export function NameEffectPicker({ value, onChange }: NameEffectPickerProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#0D0E13] border border-zinc-800">
        {BASIC_EFFECTS.map((item) => {
          const active = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              className={`py-1.5 px-2 rounded text-[11px] transition-colors whitespace-nowrap ${
                active
                  ? 'bg-zinc-800 border border-zinc-500/80 text-white font-semibold shadow-sm'
                  : 'border border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      <div className="space-y-1">
        <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          {t('lobby.effectGroupRainbow')}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">
          {RAINBOW_EFFECTS.map((item) => {
            const active = value === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-900 border-white text-white ring-1 ring-white/40'
                    : 'bg-[#0D0E13] border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <span className={getNameEffectClassName(item.id)}>{t(item.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1">
        <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">
          {t('lobby.effectGroupGradient')}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {GRADIENT_EFFECTS.map((item) => {
            const active = value === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-900 border-white text-white ring-1 ring-white/40'
                    : 'bg-[#0D0E13] border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <span className={getNameEffectClassName(item.id)}>{t(item.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
