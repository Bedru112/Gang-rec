import { useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Globe,
  Laptop,
  Settings,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { AnyAppTheme, CustomThemeDefinition } from '../types/room';
import { AppUpdateBanner } from './AppUpdateBanner';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PromoBannerCarousel } from './PromoBannerCarousel';
import { ThemeSwitcher } from './ThemeSwitcher';

const DESKTOP_RELEASES_URL = 'https://github.com/Bedru112/Gang-rec/releases/tag/exe';
const DESKTOP_INSTALLER_EXE_URL =
  'https://github.com/Bedru112/Gang-rec/releases/download/exe/gang-rec-Instalador-1.0.0.exe';
const DESKTOP_PORTABLE_EXE_URL =
  'https://github.com/Bedru112/Gang-rec/releases/download/exe/gang-rec-Portatil-1.0.0.exe';

interface AppDownloadPromptScreenProps {
  invitedRoomCode: string | null;
  theme: AnyAppTheme;
  customThemes?: CustomThemeDefinition[];
  pendingUpdateBuildId?: string | null;
  onRestartToUpdate?: () => void;
  onHighlightChristmasEvent?: () => void;
  onChangeTheme: (theme: AnyAppTheme) => void;
  onOpenThemesStore?: () => void;
  onOpenSettings?: () => void;
  onContinueOnWebsite: (dontAskAgain: boolean) => void;
}

export function AppDownloadPromptScreen({
  invitedRoomCode,
  theme,
  customThemes = [],
  pendingUpdateBuildId = null,
  onRestartToUpdate,
  onHighlightChristmasEvent,
  onChangeTheme,
  onOpenThemesStore,
  onOpenSettings,
  onContinueOnWebsite,
}: AppDownloadPromptScreenProps) {
  const [dontAskAgain, setDontAskAgain] = useState(false);
  const { t, currentOption } = useI18n();

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#070709]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 min-h-14 py-2 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/REC_preview_rev_1_6d6be4fe.png"
              alt="gang rec logo"
              width={28}
              height={28}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-md object-cover shrink-0"
            />
            <span className="text-sm font-bold tracking-tight text-white">
              gang rec
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {invitedRoomCode && (
              <div className="px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
                {t('prompt.invitePrefix')}{' '}
                <span className="font-mono font-semibold text-white">{invitedRoomCode}</span>
              </div>
            )}
            <LanguageSwitcher compact />
            <ThemeSwitcher
              theme={theme}
              customThemes={customThemes}
              onChangeTheme={onChangeTheme}
              onOpenThemesStore={onOpenThemesStore}
              compact={false}
            />
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                title={t('common.settings')}
                aria-label={t('common.settings')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t('common.settings')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-3xl space-y-4">
          {pendingUpdateBuildId && onRestartToUpdate && (
            <AppUpdateBanner
              visible
              onRestartToUpdate={onRestartToUpdate}
            />
          )}

          <PromoBannerCarousel
            compact
            isChristmasActive={theme === 'christmas'}
            onHighlightChristmasEvent={onHighlightChristmasEvent}
          />

          {currentOption.isPartial && (
            <div className="px-3 py-2 rounded-md bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200">
              {t('lang.partialNotice')}
            </div>
          )}

          <div className="max-w-2xl mx-auto rounded-lg bg-[#0D0E13] border border-zinc-800 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-800/80">
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-white">
                {t('prompt.title')}
              </h1>
              <p className="text-xs text-zinc-400 mt-1">
                {t('prompt.subtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-800/80">
              {/* PC App */}
              <div className="p-5 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                      <Laptop className="w-4 h-4 text-zinc-300 shrink-0" />
                      <span>{t('prompt.pcTitle')}</span>
                    </span>
                    <span className="text-[11px] font-mono text-zinc-400">Windows</span>
                  </div>

                  <ul className="space-y-1.5 text-xs text-zinc-400 list-disc pl-4">
                    <li>{t('prompt.pcFeat1')}</li>
                    <li>{t('prompt.pcFeat2')}</li>
                    <li>{t('prompt.pcFeat3')}</li>
                    <li>{t('prompt.pcFeat4')}</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <a
                    href={DESKTOP_INSTALLER_EXE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('prompt.downloadInstaller')}</span>
                  </a>

                  <a
                    href={DESKTOP_PORTABLE_EXE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:bg-zinc-800 hover:text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('prompt.downloadPortable')}</span>
                  </a>

                  <div className="pt-0.5">
                    <a
                      href={DESKTOP_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-200 transition-colors"
                    >
                      <span>{t('prompt.officialDownloads')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Continue on Website */}
              <div className="p-5 flex flex-col justify-between gap-5">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                    <Globe className="w-4 h-4 text-zinc-300 shrink-0" />
                    <span>{t('prompt.webTitle')}</span>
                  </div>

                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {t('prompt.webDesc')}
                  </p>

                  {invitedRoomCode && (
                    <div className="rounded-md bg-[#070709] border border-zinc-800 px-3 py-2 text-xs text-zinc-300">
                      {t('prompt.pendingInvite')}{' '}
                      <span className="font-mono font-semibold text-white">{invitedRoomCode}</span>.
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={dontAskAgain}
                      onChange={(e) => setDontAskAgain(e.target.checked)}
                      className="rounded border-zinc-700 bg-zinc-900 accent-white cursor-pointer"
                    />
                    <span>{t('prompt.dontAskAgain')}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => onContinueOnWebsite(dontAskAgain)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3.5 rounded-md bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                  >
                    <span>{t('prompt.webTitle')}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
