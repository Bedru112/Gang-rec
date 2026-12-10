import { useState } from 'react';
import {
  Bug,
  Check,
  Cpu,
  Download,
  Gauge,
  Laptop,
  Mic,
  Monitor,
  Palette,
  RotateCcw,
  Settings,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type {
  AppSettings,
  AppTheme,
  PerformanceMode,
  ScreenFocusMode,
  ScreenQualityPreset,
  VideoCodecPreference,
} from '../types/room';

type SettingsTab = 'performance' | 'audio' | 'appearance' | 'desktop';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  activeTheme: AppTheme;
  isSharingScreen?: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onApplyPerformancePreset: (mode: PerformanceMode) => void;
  onResetSettings: () => void;
  onApplyScreenQuality?: (preset: ScreenQualityPreset) => void;
  onChangeTheme: (theme: AppTheme) => void;
  onOpenThemesStore?: () => void;
  onOpenFeedback?: () => void;
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-4 p-3.5 rounded-xl bg-[#070709] border border-zinc-800 hover:border-zinc-700 text-left transition-colors"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-white">{title}</div>
        <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{description}</p>
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border transition-colors ${
          checked
            ? 'bg-emerald-500 border-emerald-400'
            : 'bg-zinc-800 border-zinc-700'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform mt-0.5 ${
            checked ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export function SettingsModal({
  isOpen,
  settings,
  activeTheme,
  isSharingScreen = false,
  onClose,
  onUpdateSettings,
  onApplyPerformancePreset,
  onResetSettings,
  onApplyScreenQuality,
  onChangeTheme,
  onOpenThemesStore,
  onOpenFeedback,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('performance');
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [installingPwa, setInstallingPwa] = useState(false);

  if (!isOpen) return null;

  const isElectronDesktop =
    typeof window !== 'undefined' && Boolean(window.gangRecDesktop?.isDesktop);

  const handlePwaInstall = async () => {
    setInstallingPwa(true);
    try {
      await install();
    } finally {
      setInstallingPwa(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0D0E13] border border-zinc-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between gap-3 shrink-0 bg-[#0A0B0F]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <Settings className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2
                id="settings-modal-title"
                className="text-base sm:text-lg font-display font-semibold text-white truncate"
              >
                Configurações
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Desempenho da tela, áudio, visual e app para PC.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label="Fechar configurações"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-zinc-800/70 bg-[#090A0D] flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('performance')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'performance'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>Desempenho & Tela</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'audio'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Áudio & Sons</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('appearance')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'appearance'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Aparência</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('desktop')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'desktop'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>App para PC</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'performance' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Perfil de Desempenho (1 clique)
                  </span>
                  {isSharingScreen && (
                    <span className="text-[11px] text-emerald-400 font-medium">
                      Aplica na hora na tela ativa
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyPerformancePreset('lite');
                      onApplyScreenQuality?.('480p24');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
                      settings.performanceMode === 'lite'
                        ? 'bg-emerald-950/35 border-emerald-500/70 text-white'
                        : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                        <Cpu className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>PC Fraco</span>
                      </span>
                      {settings.performanceMode === 'lite' && (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      480p · 24fps, codec H.264 GPU, oculta prévia local e reduz efeitos pesados.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onApplyPerformancePreset('balanced');
                      onApplyScreenQuality?.('720p30');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
                      settings.performanceMode === 'balanced'
                        ? 'bg-white/10 border-white/60 text-white'
                        : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                        <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
                        <span>Equilibrado</span>
                      </span>
                      {settings.performanceMode === 'balanced' && (
                        <Check className="w-4 h-4 text-white shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      720p · 30fps nítido sem lag, ideal para a maioria dos PCs e calls em grupo.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onApplyPerformancePreset('ultra');
                      onApplyScreenQuality?.('1080p60');
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-colors space-y-1.5 ${
                      settings.performanceMode === 'ultra'
                        ? 'bg-violet-950/35 border-violet-500/70 text-white'
                        : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                        <Zap className="w-4 h-4 text-violet-400 shrink-0" />
                        <span>PC Forte</span>
                      </span>
                      {settings.performanceMode === 'ultra' && (
                        <Check className="w-4 h-4 text-violet-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      1080p · 60fps com alto bitrate (até 8 Mbps) para PCs com placa dedicada.
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#070709] border border-zinc-800 space-y-2">
                  <label
                    htmlFor="settings-default-quality"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <Monitor className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Resolução e FPS padrão</span>
                  </label>
                  <select
                    id="settings-default-quality"
                    value={settings.defaultScreenQuality}
                    onChange={(e) => {
                      const nextQ = e.target.value as ScreenQualityPreset;
                      onUpdateSettings({ defaultScreenQuality: nextQ });
                      onApplyScreenQuality?.(nextQ);
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="480p24">480p · 24fps (Super leve)</option>
                    <option value="720p30">720p · 30fps (Recomendado)</option>
                    <option value="720p60">720p · 60fps (Fluido leve)</option>
                    <option value="1080p30">1080p · 30fps (Alta nitidez)</option>
                    <option value="1080p60">1080p · 60fps (Máximo)</option>
                  </select>
                </div>

                <div className="p-3.5 rounded-xl bg-[#070709] border border-zinc-800 space-y-2">
                  <label
                    htmlFor="settings-screen-focus"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Prioridade da imagem</span>
                  </label>
                  <select
                    id="settings-screen-focus"
                    value={settings.screenFocus}
                    onChange={(e) =>
                      onUpdateSettings({ screenFocus: e.target.value as ScreenFocusMode })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="detail">Texto / Discord (Sem embaçar)</option>
                    <option value="balanced">Equilibrado (Uso geral)</option>
                    <option value="motion">Jogos Rápidos (Priorizar FPS)</option>
                  </select>
                </div>

                <div className="p-3.5 rounded-xl bg-[#070709] border border-zinc-800 space-y-2 sm:col-span-2">
                  <label
                    htmlFor="settings-video-codec"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <Cpu className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Codec de vídeo (Hardware / CPU)</span>
                  </label>
                  <select
                    id="settings-video-codec"
                    value={settings.preferredCodec}
                    onChange={(e) =>
                      onUpdateSettings({
                        preferredCodec: e.target.value as VideoCodecPreference,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="vp8">VP8 (Mais estável e compatível — Padrão)</option>
                    <option value="h264">
                      H.264 (Usa aceleração da placa de vídeo — Economiza CPU em PC fraco)
                    </option>
                    <option value="vp9">VP9 (Mais nítido, exige um pouco mais da CPU)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <ToggleRow
                  title="Ocultar prévia da minha própria tela"
                  description="Evita renderizar o vídeo espelhado no seu PC enquanto transmite, reduzindo bastante o uso de placa de vídeo e travamentos."
                  checked={settings.hideSelfPreview}
                  onChange={(next) => onUpdateSettings({ hideSelfPreview: next })}
                />

                <ToggleRow
                  title="Modo visual leve (Menos sombras e animações)"
                  description="Desativa brilhos contínuos, desfoques e prévia ao vivo em miniaturas secundárias para deixar o site mais leve."
                  checked={settings.liteVisualMode}
                  onChange={(next) => onUpdateSettings({ liteVisualMode: next })}
                />
              </div>
            </>
          )}

          {activeTab === 'audio' && (
            <div className="space-y-2.5">
              <ToggleRow
                title="Supressão de ruído no microfone"
                description="Filtra barulho de ventoinha, teclado e fundo ao falar na call."
                checked={settings.micNoiseSuppression}
                onChange={(next) => onUpdateSettings({ micNoiseSuppression: next })}
              />
              <ToggleRow
                title="Cancelamento de eco"
                description="Evita que o som da call ou do jogo retorne pelo seu microfone."
                checked={settings.micEchoCancellation}
                onChange={(next) => onUpdateSettings({ micEchoCancellation: next })}
              />
              <ToggleRow
                title="Controle automático de ganho (AGC)"
                description="Equilibra o volume da sua voz automaticamente."
                checked={settings.micAutoGainControl}
                onChange={(next) => onUpdateSettings({ micAutoGainControl: next })}
              />
              <ToggleRow
                title="Efeitos sonoros do app"
                description="Toca os sons de entrar/sair da call, mutar microfone, fone e notificações."
                checked={settings.soundEffectsEnabled}
                onChange={(next) => onUpdateSettings({ soundEffectsEnabled: next })}
              />
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#070709] border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">Modos rápidos</div>
                    <p className="text-xs text-zinc-400">
                      Alterne entre Escuro, Claro e Cyber ou explore todos os 40 temas.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('dark')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      activeTheme === 'dark'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    Escuro
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('light')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      activeTheme === 'light'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    Claro
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('cyber')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      activeTheme === 'cyber'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    Cyber
                  </button>
                </div>

                {onOpenThemesStore && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenThemesStore();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                  >
                    <Palette className="w-4 h-4" />
                    <span>Abrir loja de temas (40 temas)</span>
                  </button>
                )}
              </div>

              {onOpenFeedback && (
                <div className="p-4 rounded-xl bg-[#070709] border border-zinc-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">Reportar bug ou sugestão</div>
                    <p className="text-xs text-zinc-400">
                      Envie qualquer problema de travamento ou ideia para o dono do app.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFeedback();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Bug className="w-3.5 h-3.5 text-amber-400" />
                    <span>Abrir reporte</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'desktop' && (
            <div className="space-y-4">
              {isElectronDesktop && (
                <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Você já está usando o aplicativo Desktop oficial do gang rec no PC.</span>
                </div>
              )}

              <div className="p-4 rounded-xl bg-[#070709] border border-zinc-800 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-emerald-400" />
                    <span>Launcher Rápido para Windows (.bat)</span>
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Abre o gang rec direto em janela própria de aplicativo no PC (sem abas extras), já configurado com aceleração de GPU e prioridade contra travamentos. Funciona na hora com Chrome, Edge ou Brave.
                  </p>
                </div>
                <a
                  href="/api/desktop/windows-launcher"
                  download="gang-rec-PC.bat"
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Launcher PC (gang-rec-PC.bat)</span>
                </a>
              </div>

              <div className="p-4 rounded-xl bg-[#070709] border border-zinc-800 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Download className="w-4 h-4 text-sky-400" />
                    <span>Pacote Electron para gerar Instalador .exe</span>
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Baixe o projeto Desktop oficial pré-apontado para este servidor, com detecção automática de jogos no Windows e captura nativa de áudio. Extraia a pasta e dê dois cliques em <strong className="text-zinc-200">GERAR-EXE-WINDOWS.bat</strong> (requer Node.js no Windows) para gerar o <span className="font-mono text-zinc-200">.exe</span> instalável e portátil.
                  </p>
                </div>
                <a
                  href="/api/desktop/package.tar.gz"
                  download="gang-rec-desktop-windows.tar.gz"
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar pacote Electron (.tar.gz)</span>
                </a>
              </div>

              {isInstallable && !isInstalled && (
                <div className="p-4 rounded-xl bg-[#070709] border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">Instalar direto pelo navegador</div>
                    <p className="text-xs text-zinc-400">
                      Cria um atalho na Área de Trabalho e Menu Iniciar instantaneamente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePwaInstall()}
                    disabled={installingPwa}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 text-black text-xs font-semibold hover:bg-emerald-400 transition-colors disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{installingPwa ? 'Instalando...' : 'Instalar agora'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-800/80 bg-[#0A0B0F] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onResetSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrão</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Pronto</span>
          </button>
        </div>
      </div>
    </div>
  );
}
