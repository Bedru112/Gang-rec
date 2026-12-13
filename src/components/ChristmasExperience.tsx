import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { SantaHatIcon } from '../data/badgesCatalog';
import { useI18n } from '../i18n/LanguageContext';

const CHRISTMAS_AUDIO_URL =
  '/assets/aistudio/bombinsound-happy-santa-logo-version-santax27s-prank-644040_cafeb054.mp3';

const SANTA_SPEAK_EVERY_MS = 60_000;
const SANTA_SPEAK_DURATION_MS = 10_000;
const CHRISTMAS_SOUND_INTERVAL_MS = 80_000; // 1 min 20 sec

interface ChristmasExperienceProps {
  isChristmasTheme: boolean;
  liteVisualMode: boolean;
  triggerBurstCount: number;
  onTriggerSanta: () => void;
}

interface SnowflakeConfig {
  id: number;
  leftPct: number;
  sizePx: number;
  durationSec: number;
  delaySec: number;
  opacity: number;
}

const LIGHT_COLORS = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#f472b6'];

export function ChristmasExperience({
  isChristmasTheme,
  liteVisualMode,
  triggerBurstCount,
  onTriggerSanta,
}: ChristmasExperienceProps) {
  const { t } = useI18n();
  const [showHoHoHo, setShowHoHoHo] = useState(false);
  const [showTouchMeBubble, setShowTouchMeBubble] = useState(false);
  const [isMusicMuted, setIsMusicMuted] = useState(false);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const duckTimerRef = useRef<number | null>(null);
  const fadeIntervalRef = useRef<number | null>(null);
  const hohohoTimerRef = useRef<number | null>(null);
  const lastBurstRef = useRef<number>(0);

  const snowflakes = useMemo<SnowflakeConfig[]>(
    () =>
      Array.from({ length: 24 }, (_, idx) => ({
        id: idx,
        leftPct: (idx * 4.3 + (idx % 3) * 1.7) % 100,
        sizePx: 3 + (idx % 4) * 1.5,
        durationSec: 8 + (idx % 6) * 2.1,
        delaySec: -(idx % 7) * 1.4,
        opacity: 0.35 + (idx % 4) * 0.14,
      })),
    []
  );

  const clearDuckTimers = useCallback(() => {
    if (duckTimerRef.current !== null) {
      window.clearTimeout(duckTimerRef.current);
      duckTimerRef.current = null;
    }
    if (fadeIntervalRef.current !== null) {
      window.clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
  }, []);

  const playFestiveSound = useCallback(
    (initialVol: number, targetDuckVol: number, duckDelayMs: number) => {
      try {
        if (!audioRef.current) {
          const audio = new Audio(CHRISTMAS_AUDIO_URL);
          audio.loop = false;
          audio.preload = 'auto';
          audio.onended = () => {
            setIsMusicPlaying(false);
          };
          audioRef.current = audio;
        }
        const audio = audioRef.current;
        audio.loop = false;
        audio.muted = isMusicMuted;
        if (isMusicMuted) return;

        audio.currentTime = 0;
        audio.volume = initialVol;
        clearDuckTimers();

        void audio
          .play()
          .then(() => {
            setIsMusicPlaying(true);
          })
          .catch(() => {
            setIsMusicPlaying(false);
          });

        duckTimerRef.current = window.setTimeout(() => {
          fadeIntervalRef.current = window.setInterval(() => {
            if (!audioRef.current) {
              clearDuckTimers();
              return;
            }
            const nextVol = Math.max(targetDuckVol, audioRef.current.volume - 0.05);
            audioRef.current.volume = nextVol;
            if (nextVol <= targetDuckVol && fadeIntervalRef.current !== null) {
              window.clearInterval(fadeIntervalRef.current);
              fadeIntervalRef.current = null;
            }
          }, 120);
        }, duckDelayMs);
      } catch {
        // ignore audio failures
      }
    },
    [clearDuckTimers, isMusicMuted]
  );

  // Hidden Santa speaks "Toque em mim!" for 10 seconds every 60 seconds
  useEffect(() => {
    if (isChristmasTheme) {
      setShowTouchMeBubble(false);
      return;
    }

    let hideTimeout: number | null = null;
    const triggerSpeech = () => {
      setShowTouchMeBubble(true);
      if (hideTimeout !== null) window.clearTimeout(hideTimeout);
      hideTimeout = window.setTimeout(() => {
        setShowTouchMeBubble(false);
      }, SANTA_SPEAK_DURATION_MS);
    };

    const speakInterval = window.setInterval(triggerSpeech, SANTA_SPEAK_EVERY_MS);

    return () => {
      window.clearInterval(speakInterval);
      if (hideTimeout !== null) window.clearTimeout(hideTimeout);
    };
  }, [isChristmasTheme]);

  // Stop music cleanly if user switches away from Christmas theme
  useEffect(() => {
    if (isChristmasTheme) return;
    clearDuckTimers();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsMusicPlaying(false);
    }
  }, [clearDuckTimers, isChristmasTheme]);

  // Trigger celebratory Ho-ho-ho + loud intro music when Santa is clicked
  useEffect(() => {
    if (triggerBurstCount <= 0 || triggerBurstCount === lastBurstRef.current) return;
    lastBurstRef.current = triggerBurstCount;

    setShowHoHoHo(true);
    if (hohohoTimerRef.current !== null) {
      window.clearTimeout(hohohoTimerRef.current);
    }
    hohohoTimerRef.current = window.setTimeout(() => {
      setShowHoHoHo(false);
    }, 3300);

    playFestiveSound(0.72, 0.12, 6800);
  }, [playFestiveSound, triggerBurstCount]);

  // Activate the festive sound every 1 minute and 20 seconds (80,000ms) while Christmas theme is active
  useEffect(() => {
    if (!isChristmasTheme || isMusicMuted) return;

    const soundInterval = window.setInterval(() => {
      playFestiveSound(0.24, 0.11, 4500);
    }, CHRISTMAS_SOUND_INTERVAL_MS);

    return () => {
      window.clearInterval(soundInterval);
    };
  }, [isChristmasTheme, isMusicMuted, playFestiveSound]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMusicMuted;
    }
  }, [isMusicMuted]);

  useEffect(() => {
    return () => {
      clearDuckTimers();
      if (hohohoTimerRef.current !== null) window.clearTimeout(hohohoTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [clearDuckTimers]);

  const handleToggleMusic = () => {
    const nextMuted = !isMusicMuted;
    setIsMusicMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
    if (!nextMuted) {
      if (!audioRef.current || audioRef.current.paused) {
        playFestiveSound(0.24, 0.11, 4500);
      }
    } else if (audioRef.current) {
      audioRef.current.pause();
      setIsMusicPlaying(false);
    }
  };

  return (
    <>
      {/* Christmas falling snow + festive string lights overlay */}
      {isChristmasTheme && !liteVisualMode && (
        <div
          className="pointer-events-none fixed inset-0 z-30 overflow-hidden gang-snow-layer"
          aria-hidden="true"
        >
          {/* Subtle string lights across top edge */}
          <div className="absolute top-0 inset-x-0 h-5 flex items-start justify-around px-6 opacity-80">
            {Array.from({ length: 18 }).map((_, idx) => {
              const color = LIGHT_COLORS[idx % LIGHT_COLORS.length];
              return (
                <div key={idx} className="flex flex-col items-center">
                  <div className="w-px h-1.5 bg-emerald-950/90" />
                  <span
                    className="w-2.5 h-2.5 rounded-full gang-christmas-bulb"
                    style={{
                      backgroundColor: color,
                      boxShadow: `0 0 8px ${color}`,
                      animationDelay: `${(idx % 5) * 0.35}s`,
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* Gentle snow particles */}
          {snowflakes.map((flake) => (
            <span
              key={flake.id}
              className="absolute -top-4 rounded-full bg-white gang-snow-flake"
              style={{
                left: `${flake.leftPct}%`,
                width: `${flake.sizePx}px`,
                height: `${flake.sizePx}px`,
                opacity: flake.opacity,
                animationDuration: `${flake.durationSec}s`,
                animationDelay: `${flake.delaySec}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Celebratory Ho-ho-ho toast burst */}
      {showHoHoHo && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4">
          <div className="gang-hohoho-banner flex items-center gap-3 px-5 py-3 rounded-2xl bg-gradient-to-r from-red-900/95 via-emerald-950/95 to-red-900/95 border border-amber-300/60 shadow-2xl">
            <SantaHatIcon size={30} tilted />
            <div>
              <p className="text-base sm:text-lg font-extrabold tracking-tight text-amber-200">
                Ho ho ho! 🎅
              </p>
              <p className="text-xs text-emerald-100/90">{t('christmas.unlockedBanner')}</p>
            </div>
          </div>
        </div>
      )}

      {/* Ambient music quick mute/unmute pill when Christmas theme is active */}
      {isChristmasTheme && (
        <div className="fixed bottom-3 right-3 z-40 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMusic}
            title={isMusicMuted || !isMusicPlaying ? t('christmas.playMusic') : t('christmas.muteMusic')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0d2618]/95 hover:bg-[#143723] border border-amber-400/45 text-xs font-medium text-amber-200 shadow-lg transition cursor-pointer"
          >
            {isMusicMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-red-300" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
            )}
            <span className="hidden sm:inline">{t('christmas.musicLabel')}</span>
          </button>
        </div>
      )}

      {/* Larger peeking Santa Claus Easter Egg in bottom-right corner */}
      {!isChristmasTheme && (
        <div className="fixed bottom-2 right-3 z-40 flex flex-col items-end gap-1.5">
          {showTouchMeBubble && (
            <div className="pointer-events-none relative px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold shadow-xl border border-amber-300/60 animate-bounce whitespace-nowrap">
              {t('christmas.touchMeBubble')} 🎅
              <span
                className="absolute -bottom-1.5 right-6 w-3 h-3 bg-red-600 border-r border-b border-amber-300/60 rotate-45"
                aria-hidden="true"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onTriggerSanta}
            title={t('christmas.hiddenSantaHint')}
            aria-label={t('christmas.hiddenSantaHint')}
            className="group cursor-pointer focus:outline-none transition-transform duration-300 hover:scale-105 opacity-90 hover:opacity-100"
          >
            <svg
              className="w-[82px] h-[82px] sm:w-[94px] sm:h-[94px] drop-shadow-xl"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Red Santa Hat */}
              <path
                d="M16 28C17 15 27 7 39 8C46 8.5 51 14 52 21C48 18 43 17 38 19C35 20 35 24 38 26L16 28Z"
                fill="#dc2626"
                stroke="#7f1d1d"
                strokeWidth="1.5"
              />
              <circle cx="52.5" cy="21" r="4.5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1" />
              {/* Face */}
              <circle cx="31" cy="36" r="13" fill="#fed7aa" />
              {/* Fur brim */}
              <rect x="15" y="23" width="32" height="7" rx="3.5" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1" />
              {/* Eyes */}
              <circle cx="26.5" cy="34.5" r="1.8" fill="#1e293b" />
              <circle cx="35.5" cy="34.5" r="1.8" fill="#1e293b" />
              {/* Rosy cheeks */}
              <circle cx="23" cy="37.5" r="2.2" fill="#fda4af" opacity="0.7" />
              <circle cx="39" cy="37.5" r="2.2" fill="#fda4af" opacity="0.7" />
              {/* Nose */}
              <circle cx="31" cy="37.2" r="2.4" fill="#fb7185" />
              {/* Fluffy Beard */}
              <path
                d="M17 39C17 49 23 58 31 58C39 58 45 49 45 39C42 41 38 42 31 42C24 42 20 41 17 39Z"
                fill="#ffffff"
                stroke="#e2e8f0"
                strokeWidth="1.2"
              />
              {/* Mustache */}
              <path
                d="M22 40C24 38 28 38 31 40C34 38 38 38 40 40C38 42.5 34 43 31 41.5C28 43 24 42.5 22 40Z"
                fill="#f8fafc"
              />
            </svg>
          </button>
        </div>
      )}
    </>
  );
}
