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
import type { AppTheme } from '../types/room';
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

  return (
    <div className="min-h-screen bg-[#070709] text-zinc-100 flex flex-col">
      <header className="border-b border-zinc-800/80 bg-[#070709]">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/cropped_circle_image__1__0b913316.png"
              alt="Logotipo do gang rec"
              width={36}
              height={36}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-full object-cover shrink-0"
            />
            <span className="text-lg font-display font-bold tracking-tight text-white">
              gang rec
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {invitedRoomCode && (
              <div className="px-3 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
                Convite para sala{' '}
                <span className="font-mono font-semibold text-white">{invitedRoomCode}</span>
              </div>
            )}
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
                title="Configurações de desempenho, áudio e App PC"
                aria-label="Configurações"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 hover:text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span>Configurações</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl rounded-2xl bg-[#0D0E13] border border-zinc-800/90 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-2 text-center sm:text-left">
            <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-white">
              Como você prefere usar o gang rec?
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Você pode baixar o aplicativo oficial para Windows (.exe) para rodar mais leve durante os jogos, ou continuar direto pelo navegador.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* PC App Card */}
            <div className="rounded-2xl bg-[#070709] border border-emerald-500/45 p-5 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-base font-display font-bold text-white">
                    <Laptop className="w-5 h-5 text-emerald-400 shrink-0" />
                    <span>App para PC (.exe)</span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-400">Recomendado</span>
                </div>

                <ul className="space-y-2 text-xs text-zinc-300">
                  <li className="flex items-start gap-2">
                    <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Menos travamentos na tela e prioridade de GPU fora do navegador</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Detecta automaticamente o jogo aberto</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Captura áudio do sistema e jogos direto</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>Atualiza sozinho sempre que o site é atualizado</span>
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
                  <span>Baixar Instalador (.exe)</span>
                </a>

                <a
                  href={DESKTOP_PORTABLE_EXE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Baixar Versão Portátil (.exe)</span>
                </a>

                <div className="text-center pt-0.5">
                  <a
                    href={DESKTOP_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors"
                  >
                    <span>Ver página oficial de downloads</span>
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
                  <span>Continuar no site</span>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Acesse direto pelo navegador sem instalar nada agora. Você ainda pode baixar o app depois quando quiser nas Configurações.
                </p>

                {invitedRoomCode && (
                  <div className="rounded-xl bg-zinc-900/80 border border-zinc-800 px-3 py-2.5 text-xs text-zinc-300">
                    Você tem um convite pendente para entrar na sala{' '}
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
                  <span>Não perguntar novamente neste navegador</span>
                </label>

                <button
                  type="button"
                  onClick={() => onContinueOnWebsite(dontAskAgain)}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-zinc-900 border border-zinc-700 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
                >
                  <span>Continuar no site</span>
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
