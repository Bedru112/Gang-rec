import { useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Gamepad2,
  Globe,
  Laptop,
  RefreshCw,
  Settings,
  Volume2,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/LanguageContext';
import type { AppTheme } from '../types/room';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';

const DESKTOP_RELEASES_URL = 'https://github.com/Bedru112/Gang-rec/releases/tag/exe';
const DESKTOP_INSTALLER_EXE_URL =
  'https://github.com/Bedru112/Gang-rec/releases/download/exe/gang-rec-Instalador-1.0.0.exe';
const DESKTOP_PORTABLE_EXE_URL =
  'https://github.com/Bedru112/Gang-rec/releases/download/exe/gang-rec-Portatil-1.0.0.exe';

interface AppDownloadPromptScreenProps {
  invitedRoomCode: string | null;
  theme: AppTheme;
  onChangeTheme: (theme: AppTheme) => void;
  onOpenThemesStore?: () => void;
  onOpenSettings?: () => void;
  onContinueOnWebsite: (dontAskAgain: boolean) => void;
}

export function AppDownloadPromptScreen({
  invitedRoomCode,
  theme,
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
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/REC_preview_rev_1_6d6be4fe.png"
              alt="Logotipo do gang rec"
              width={36}
              height={36}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover shrink-0"
            />
            <span className="text-lg font-display font-bold tracking-tight text-white">
              gang rec
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {invitedRoomCode && (
              <div className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
                {t('prompt.invitePrefix')}{' '}
                <span className="font-mono font-semibold text-white">{invitedRoomCode}</span>
              </div>
            )}
            <LanguageSwitcher compact />
            <ThemeSwitcher
              theme={theme}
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
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span>{t('common.settings')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-8 shadow-2xl space-y-6">
          {currentOption.isPartial && (
            <div className="px-3.5 py-2 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200 text-center sm:text-left">
              {t('lang.partialNotice')}
            </div>
          )}

          <div className="space-y-2 text-center sm:text-left">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white">
              {t('prompt.title')}
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {t('prompt.subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* PC App Card */}
            <div className="rounded-2xl bg-[#070709] border border-emerald-500/45 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-base font-display font-bold text-white">
                    <Laptop className="w-5 h-5 text-emerald-400 shrink-0" />
                    <span>{t('prompt.pcTitle')}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400">
                    {t('prompt.pcRecommended')}
                  </span>
                </div>

                <ul className="space-y-2 text-xs text-zinc-300">
                  <li className="flex items-start gap-2">
                    <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('prompt.pcFeat1')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('prompt.pcFeat2')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('prompt.pcFeat3')}</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{t('prompt.pcFeat4')}</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <a
                  href={DESKTOP_INSTALLER_EXE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{t('prompt.downloadInstaller')}</span>
                </a>

                <a
                  href={DESKTOP_PORTABLE_EXE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('prompt.downloadPortable')}</span>
                </a>

                <div className="text-center pt-0.5">
                  <a
                    href={DESKTOP_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors"
                  >
                    <span>{t('prompt.officialDownloads')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>

            {/* Continue on Website Card */}
            <div className="rounded-2xl bg-[#070709] border border-zinc-800 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-base font-display font-bold text-white">
                  <Globe className="w-5 h-5 text-sky-400 shrink-0" />
                  <span>{t('prompt.webTitle')}</span>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  {t('prompt.webDesc')}
                </p>

                {invitedRoomCode && (
                  <div className="rounded-xl bg-zinc-900/80 border border-zinc-800 px-3 py-2.5 text-xs text-zinc-300">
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
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
                >
                  <span>{t('prompt.webTitle')}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
