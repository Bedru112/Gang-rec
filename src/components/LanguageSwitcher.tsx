import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n/LanguageContext';

interface LanguageSwitcherProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export function LanguageSwitcher({
  compact = false,
  fullWidth = false,
}: LanguageSwitcherProps) {
  const { language, setLanguage, currentOption, t } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'}`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={t('lang.selectHint')}
        className={`${
          fullWidth ? 'w-full justify-between' : ''
        } inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Globe className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span className="truncate">
            {compact ? currentOption.shortLabel : currentOption.nativeName}
          </span>
          {currentOption.isPartial && (
            <span className="text-[10px] text-amber-400 font-medium">Beta</span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-zinc-500 transition-transform shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('lang.label')}
          className={`absolute ${
            fullWidth ? 'left-0 right-0 bottom-full mb-1.5' : 'right-0 top-full mt-1.5 w-64'
          } z-50 rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl p-1 space-y-0.5`}
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setLanguage(opt.code);
                  setOpen(false);
                }}
                className={`w-full flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-md text-left transition-colors ${
                  active
                    ? 'bg-white text-black'
                    : 'text-zinc-200 hover:bg-zinc-800/80 hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-snug">
                    {opt.label}
                  </div>
                  {opt.isPartial && (
                    <div
                      className={`text-[10px] leading-tight mt-0.5 ${
                        active ? 'text-zinc-700' : 'text-amber-400/90'
                      }`}
                    >
                      {opt.partialNote}
                    </div>
                  )}
                </div>
                {active && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
