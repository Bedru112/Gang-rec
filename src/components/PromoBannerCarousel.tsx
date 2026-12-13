import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, MonitorUp, Sparkles } from 'lucide-react';
import { SantaHatIcon } from '../data/badgesCatalog';
import { useI18n } from '../i18n/LanguageContext';

export const GANG_DISCORD_INVITE_URL = 'https://discord.gg/sQ5qteARy';

interface PromoBannerCarouselProps {
  compact?: boolean;
  isChristmasActive?: boolean;
  onHighlightChristmasEvent?: () => void;
}

export function PromoBannerCarousel({
  compact = false,
}: PromoBannerCarouselProps) {
  const { t } = useI18n();
  const [slideIndex, setSlideIndex] = useState(0);
  const [copiedDiscord, setCopiedDiscord] = useState(false);

  const totalSlides = 3;

  // Auto-rotate slides every 5 seconds; resets cleanly whenever user manually changes slide
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % totalSlides);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [slideIndex]);

  const handleCopyInvite = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(GANG_DISCORD_INVITE_URL).catch(() => {});
    }
    setCopiedDiscord(true);
    window.setTimeout(() => setCopiedDiscord(false), 1800);
  };

  const goPrev = () => setSlideIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  const goNext = () => setSlideIndex((prev) => (prev + 1) % totalSlides);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-zinc-800/80 bg-[#04070f] ${
        compact ? 'h-[136px] sm:h-[164px]' : 'h-[146px] sm:h-[176px]'
      }`}
    >
      {/* Slide 0: GANG Server Discord */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          slideIndex === 0 ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
        }`}
      >
        <div className="w-full h-full bg-black flex items-center justify-between px-11 sm:px-14 py-3 gap-4">
          <a
            href={GANG_DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="h-full aspect-video max-w-[260px] sm:max-w-[300px] shrink-0 rounded-xl overflow-hidden flex items-center justify-center bg-black"
            title="discord.gg/sQ5qteARy"
          >
            <img
              src="/assets/aistudio/GANG__2__ca9fa24e.png"
              alt="GANG Server — discord.gg/sQ5qteARy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center select-none"
            />
          </a>

          <div className="hidden md:flex flex-col justify-center min-w-0 flex-1 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
              Discord Oficial
            </span>
            <p className="text-sm sm:text-base font-bold text-white truncate">
              {t('lobby.discordServer')}
            </p>
            <p className="text-xs text-zinc-400 truncate">
              discord.gg/sQ5qteARy
            </p>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row items-end sm:items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900/95 hover:bg-zinc-800 border border-zinc-700/80 text-xs font-medium text-zinc-200 transition cursor-pointer whitespace-nowrap"
              title={t('promo.copyDiscord')}
            >
              {copiedDiscord ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {copiedDiscord ? t('promo.copied') : t('promo.copyLink')}
              </span>
            </button>
            <a
              href={GANG_DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition whitespace-nowrap"
            >
              <span>{t('promo.joinServer')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Slide 1: GANG REC Cover (exact 16:9 showcase card + companion text — zero stretching or black void) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          slideIndex === 1 ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
        }`}
      >
        <div className="w-full h-full bg-gradient-to-r from-[#020714] via-[#061128] to-[#030816] px-11 sm:px-14 py-3 flex items-center justify-between gap-4 relative overflow-hidden">
          <div className="h-full aspect-video shrink-0 rounded-xl overflow-hidden border border-sky-500/25 shadow-lg bg-[#020611] mx-auto md:mx-0">
            <img
              src="/assets/aistudio/gangrec_33d5ad89.jpg"
              alt="gang rec — Compartilhe sua tela em até 1080p 60fps"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center select-none"
            />
          </div>

          <div className="hidden md:flex flex-col justify-center min-w-0 flex-1 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
              <MonitorUp className="w-3.5 h-3.5" />
              <span>{t('promo.coverBadge')}</span>
            </div>
            <p className="text-sm sm:text-base font-bold text-white truncate">
              {t('promo.coverTitle')}
            </p>
            <p className="text-xs text-sky-100/80 line-clamp-2 max-w-lg">
              {t('promo.coverDesc')}
            </p>
          </div>
        </div>
      </div>

      {/* Slide 2: Evento de Natal do Server GANG */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          slideIndex === 2 ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
        }`}
      >
        <div className="w-full h-full bg-gradient-to-r from-[#18070a] via-[#0b2316] to-[#1a0b0d] px-11 sm:px-14 py-3 flex items-center justify-between gap-4 relative overflow-hidden">
          <div
            className="pointer-events-none absolute -left-8 -top-8 w-36 h-36 rounded-full bg-red-600/20 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute right-10 -bottom-10 w-44 h-44 rounded-full bg-amber-400/15 blur-2xl"
            aria-hidden="true"
          />

          <div className="flex items-center gap-3.5 min-w-0 relative z-10">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-red-950/75 border border-amber-400/40 flex items-center justify-center shrink-0">
              <SantaHatIcon size={34} tilted />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t('promo.christmasBadge')}</span>
              </div>
              <p className="text-sm sm:text-base font-bold text-white truncate">
                {t('promo.christmasTitle')}
              </p>
              <p className="text-xs text-emerald-100/85 line-clamp-2 max-w-xl">
                {t('promo.christmasDesc')}
              </p>
            </div>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row items-end sm:items-center gap-2 relative z-10">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-400/35 text-xs font-medium text-emerald-100 transition cursor-pointer whitespace-nowrap"
              title={t('promo.copyDiscord')}
            >
              {copiedDiscord ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedDiscord ? t('promo.copied') : t('promo.copyLink')}</span>
            </button>
            <a
              href={GANG_DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 border border-amber-300/45 text-xs font-semibold text-white transition whitespace-nowrap"
            >
              <span>{t('promo.christmasCtaBtn')}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>

      {/* Navigation arrows */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Banner anterior"
        className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/65 hover:bg-black/90 border border-white/20 flex items-center justify-center text-white/85 hover:text-white transition cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={goNext}
        aria-label="Próximo banner"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/65 hover:bg-black/90 border border-white/20 flex items-center justify-center text-white/85 hover:text-white transition cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Dots indicator */}
      <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65">
        {[0, 1, 2].map((idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setSlideIndex(idx)}
            aria-label={`Slide ${idx + 1}`}
            className={`h-1.5 rounded-full transition-all cursor-pointer ${
              slideIndex === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/45 hover:bg-white/75'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
