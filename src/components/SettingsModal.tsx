import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bug,
  Check,
  Cpu,
  Download,
  ExternalLink,
  Gauge,
  Globe,
  Headphones,
  Laptop,
  Mic,
  MicOff,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n/LanguageContext';
import type {
  AnyAppTheme,
  AppSettings,
  PerformanceMode,
  ScreenFocusMode,
  ScreenQualityPreset,
  VideoCodecPreference,
} from '../types/room';

export type SettingsTab = 'performance' | 'audio' | 'appearance' | 'desktop';

const DESKTOP_RELEASES_URL = 'https://github.com/Bedru112/Gang-rec/releases/tag/exe';
const DESKTOP_INSTALLER_EXE_URL =
  'https://github.com/Bedru112/Gang-rec/releases/download/exe/gang-rec-Instalador-1.0.0.exe';
const DESKTOP_PORTABLE_EXE_URL =
  'https://github.com/Bedru112/Gang-rec/releases/download/exe/gang-rec-Portatil-1.0.0.exe';

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  settings: AppSettings;
  activeTheme: AnyAppTheme;
  isSharingScreen?: boolean;
  isQuickAccount?: boolean;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onApplyPerformancePreset: (mode: PerformanceMode) => void;
  onResetSettings: () => void;
  onApplyScreenQuality?: (preset: ScreenQualityPreset) => void;
  onChangeTheme: (theme: AnyAppTheme) => void;
  onOpenThemesStore?: () => void;
  onOpenFeedback?: () => void;
  onCheckAppUpdate?: () => Promise<'updated' | 'up-to-date'>;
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
      className="w-full flex items-center justify-between gap-4 p-3 rounded-md bg-[#070709] border border-zinc-800 hover:border-zinc-700 text-left transition-colors"
    >
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-medium text-white">{title}</div>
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
  initialTab = 'performance',
  settings,
  activeTheme,
  isSharingScreen = false,
  isQuickAccount = false,
  onClose,
  onUpdateSettings,
  onApplyPerformancePreset,
  onResetSettings,
  onApplyScreenQuality,
  onChangeTheme,
  onOpenThemesStore,
  onOpenFeedback,
  onCheckAppUpdate,
}: SettingsModalProps) {
  const { language, setLanguage, t } = useI18n();
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    isQuickAccount && initialTab === 'appearance' ? 'performance' : initialTab
  );
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [installingPwa, setInstallingPwa] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateCheckMessage, setUpdateCheckMessage] = useState<string | null>(null);

  // Audio device listing & live mic test state
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const [monitorMicAudio, setMonitorMicAudio] = useState(false);
  const [micTestLevel, setMicTestLevel] = useState(0);
  const [micTestError, setMicTestError] = useState<string | null>(null);

  const micTestRef = useRef<{
    stream: MediaStream;
    ctx: AudioContext;
    source: MediaStreamAudioSourceNode;
    gainNode: GainNode;
    analyser: AnalyserNode;
    monitorConnected: boolean;
    rafId: number;
  } | null>(null);

  const stopMicTest = useCallback(() => {
    const active = micTestRef.current;
    if (active) {
      micTestRef.current = null;
      if (active.rafId) {
        cancelAnimationFrame(active.rafId);
      }
      try {
        active.source.disconnect();
        active.gainNode.disconnect();
        active.analyser.disconnect();
      } catch {
        // ignore
      }
      try {
        active.stream.getTracks().forEach((track) => track.stop());
      } catch {
        // ignore
      }
      try {
        if (active.ctx.state !== 'closed') {
          void active.ctx.close().catch(() => {});
        }
      } catch {
        // ignore
      }
    }
    setIsTestingMic(false);
    setMicTestLevel(0);
  }, []);

  const refreshMicDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    setLoadingDevices(true);
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(devices.filter((d) => d.kind === 'audioinput'));
    } catch {
      // ignore
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  const startMicTest = useCallback(async () => {
    stopMicTest();
    setMicTestError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicTestError(t('settings.micTestUnsupported'));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: settings.micDeviceId ? { exact: settings.micDeviceId } : undefined,
          noiseSuppression: settings.micNoiseSuppression,
          echoCancellation: settings.micEchoCancellation,
          autoGainControl: settings.micAutoGainControl,
        },
        video: false,
      });

      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((tr) => tr.stop());
        setMicTestError(t('settings.micTestUnsupported'));
        return;
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const source = ctx.createMediaStreamSource(stream);
      const gainNode = ctx.createGain();
      gainNode.gain.value = Math.max(0, Math.min(2, settings.micGainPercent / 100));
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.5;

      source.connect(gainNode);
      gainNode.connect(analyser);
      if (monitorMicAudio) {
        gainNode.connect(ctx.destination);
      }

      const data = new Float32Array(analyser.fftSize);
      const tick = () => {
        if (!micTestRef.current) return;
        analyser.getFloatTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          sumSq += data[i] * data[i];
        }
        const rms = Math.sqrt(sumSq / data.length);
        const pct = Math.min(100, Math.round(rms * 260));
        setMicTestLevel(pct);
        micTestRef.current.rafId = requestAnimationFrame(tick);
      };

      micTestRef.current = {
        stream,
        ctx,
        source,
        gainNode,
        analyser,
        monitorConnected: monitorMicAudio,
        rafId: 0,
      };
      micTestRef.current.rafId = requestAnimationFrame(tick);
      setIsTestingMic(true);
      void refreshMicDevices();
    } catch {
      stopMicTest();
      setMicTestError(t('settings.micTestDenied'));
    }
  }, [
    monitorMicAudio,
    refreshMicDevices,
    settings.micAutoGainControl,
    settings.micDeviceId,
    settings.micEchoCancellation,
    settings.micGainPercent,
    settings.micNoiseSuppression,
    stopMicTest,
    t,
  ]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(isQuickAccount && initialTab === 'appearance' ? 'performance' : initialTab);
      setUpdateCheckMessage(null);
      setMicTestError(null);
    } else {
      stopMicTest();
    }
  }, [initialTab, isOpen, isQuickAccount, stopMicTest]);

  useEffect(() => {
    if (isOpen && activeTab === 'audio') {
      void refreshMicDevices();
    } else {
      stopMicTest();
    }
  }, [activeTab, isOpen, refreshMicDevices, stopMicTest]);

  useEffect(() => {
    const active = micTestRef.current;
    if (!active) return;
    try {
      const gainVal = Math.max(0, Math.min(2, settings.micGainPercent / 100));
      active.gainNode.gain.setTargetAtTime(gainVal, active.ctx.currentTime, 0.02);
    } catch {
      // ignore
    }
  }, [settings.micGainPercent]);

  useEffect(() => {
    const active = micTestRef.current;
    if (!active) return;
    try {
      if (monitorMicAudio && !active.monitorConnected) {
        active.gainNode.connect(active.ctx.destination);
        active.monitorConnected = true;
      } else if (!monitorMicAudio && active.monitorConnected) {
        active.gainNode.disconnect(active.ctx.destination);
        active.monitorConnected = false;
      }
    } catch {
      // ignore
    }
  }, [monitorMicAudio]);

  useEffect(() => {
    return () => {
      stopMicTest();
    };
  }, [stopMicTest]);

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

  const micGainPresets = [0, 50, 100, 150, 200];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg bg-[#0D0E13] border border-zinc-800 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800/80 flex items-center justify-between gap-3 shrink-0 bg-[#0A0B0F]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
              <Settings className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2
                id="settings-modal-title"
                className="text-sm sm:text-base font-display font-semibold text-white truncate"
              >
                {t('common.settings')}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {t('settings.subtitle')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors shrink-0"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2 border-b border-zinc-800/80 bg-[#070709] flex items-center gap-1 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('performance')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'performance'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>{t('settings.tabPerf')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'audio'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{t('settings.tabAudio')}</span>
          </button>

          {!isQuickAccount && (
            <button
              type="button"
              onClick={() => setActiveTab('appearance')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'appearance'
                  ? 'bg-white text-black'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>{t('settings.tabAppearance')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('desktop')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'desktop'
                ? 'bg-white text-black'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>{t('settings.tabDesktop')}</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'performance' && (
            <>
              <div className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                    <Globe className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span>{t('lang.selectTitle')}</span>
                  </div>
                  <span className="text-[11px] text-amber-400/90">
                    {t('lang.selectHint')}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const active = opt.code === language;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLanguage(opt.code)}
                        className={`p-2 rounded-md border text-left transition-colors ${
                          active
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                        }`}
                      >
                        <div className="text-xs font-semibold">{opt.nativeName}</div>
                        <div
                          className={`text-[10px] leading-tight mt-0.5 ${
                            active
                              ? opt.isPartial
                                ? 'text-zinc-700'
                                : 'text-zinc-600'
                              : opt.isPartial
                                ? 'text-amber-400/90'
                                : 'text-emerald-400/90'
                          }`}
                        >
                          {opt.isPartial ? opt.partialNote : '100%'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-300">
                    {t('settings.perfPresets')}
                  </span>
                  {isSharingScreen && (
                    <span className="text-[11px] text-emerald-400 font-medium">
                      {t('settings.appliesNow')}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyPerformancePreset('lite');
                      onApplyScreenQuality?.('480p24');
                    }}
                    className={`p-3 rounded-md border text-left transition-colors space-y-1 ${
                      settings.performanceMode === 'lite'
                        ? 'bg-zinc-900 border-white text-white'
                        : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white">
                        <Cpu className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                        <span>{t('settings.liteTitle')}</span>
                      </span>
                      {settings.performanceMode === 'lite' && (
                        <Check className="w-3.5 h-3.5 text-white shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      {t('settings.liteDesc')}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onApplyPerformancePreset('balanced');
                      onApplyScreenQuality?.('720p30');
                    }}
                    className={`p-3 rounded-md border text-left transition-colors space-y-1 ${
                      settings.performanceMode === 'balanced'
                        ? 'bg-zinc-900 border-white text-white'
                        : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white">
                        <Gauge className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                        <span>{t('settings.balancedTitle')}</span>
                      </span>
                      {settings.performanceMode === 'balanced' && (
                        <Check className="w-3.5 h-3.5 text-white shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      {t('settings.balancedDesc')}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onApplyPerformancePreset('ultra');
                      onApplyScreenQuality?.('1080p60');
                    }}
                    className={`p-3 rounded-md border text-left transition-colors space-y-1 ${
                      settings.performanceMode === 'ultra'
                        ? 'bg-zinc-900 border-white text-white'
                        : 'bg-[#070709] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white">
                        <Zap className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
                        <span>{t('settings.ultraTitle')}</span>
                      </span>
                      {settings.performanceMode === 'ultra' && (
                        <Check className="w-3.5 h-3.5 text-white shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">
                      {t('settings.ultraDesc')}
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-md bg-[#070709] border border-zinc-800 space-y-1.5">
                  <label
                    htmlFor="settings-default-quality"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <Monitor className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{t('settings.defaultQualityLabel')}</span>
                  </label>
                  <select
                    id="settings-default-quality"
                    value={settings.defaultScreenQuality}
                    onChange={(e) => {
                      const nextQ = e.target.value as ScreenQualityPreset;
                      onUpdateSettings({ defaultScreenQuality: nextQ });
                      onApplyScreenQuality?.(nextQ);
                    }}
                    className="w-full px-2.5 py-2 rounded-md bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="480p24">{t('settings.q480p24')}</option>
                    <option value="720p30">{t('settings.q720p30')}</option>
                    <option value="720p60">{t('settings.q720p60')}</option>
                    <option value="1080p30">{t('settings.q1080p30')}</option>
                    <option value="1080p60">{t('settings.q1080p60')}</option>
                  </select>
                </div>

                <div className="p-3 rounded-md bg-[#070709] border border-zinc-800 space-y-1.5">
                  <label
                    htmlFor="settings-screen-focus"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{t('settings.screenFocusLabel')}</span>
                  </label>
                  <select
                    id="settings-screen-focus"
                    value={settings.screenFocus}
                    onChange={(e) =>
                      onUpdateSettings({ screenFocus: e.target.value as ScreenFocusMode })
                    }
                    className="w-full px-2.5 py-2 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="detail">{t('settings.focusDetail')}</option>
                    <option value="balanced">{t('settings.focusBalanced')}</option>
                    <option value="motion">{t('settings.focusMotion')}</option>
                  </select>
                </div>

                <div className="p-3 rounded-md bg-[#070709] border border-zinc-800 space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="settings-video-codec"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <Cpu className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{t('settings.videoCodecLabel')}</span>
                  </label>
                  <select
                    id="settings-video-codec"
                    value={settings.preferredCodec}
                    onChange={(e) =>
                      onUpdateSettings({
                        preferredCodec: e.target.value as VideoCodecPreference,
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="vp8">{t('settings.codecVp8')}</option>
                    <option value="h264">{t('settings.codecH264')}</option>
                    <option value="vp9">{t('settings.codecVp9')}</option>
                  </select>
                </div>
              </div>

              {/* Custom Fine-Tuning Controls */}
              <div className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Sliders className="w-3.5 h-3.5 text-zinc-400" />
                    <span>{t('settings.customTuningTitle')}</span>
                  </div>
                  {(settings.screenBitrateKbps > 0 ||
                    settings.screenFramerateCap > 0 ||
                    settings.screenResolutionScale !== 1) && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          screenBitrateKbps: 0,
                          screenFramerateCap: 0,
                          screenResolutionScale: 1,
                        })
                      }
                      className="text-[11px] font-medium text-zinc-400 hover:text-white transition-colors"
                    >
                      {t('settings.customBackToAuto')}
                    </button>
                  )}
                </div>

                {/* Custom Max Bitrate */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label htmlFor="settings-custom-bitrate" className="text-zinc-300 font-medium">
                      {t('settings.customBitrateLabel')}
                    </label>
                    <span className="font-mono text-white">
                      {settings.screenBitrateKbps === 0
                        ? t('settings.autoLabel')
                        : `${settings.screenBitrateKbps} kbps`}
                    </span>
                  </div>
                  <input
                    id="settings-custom-bitrate"
                    type="range"
                    min={0}
                    max={6000}
                    step={200}
                    value={settings.screenBitrateKbps}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      const nextKbps = raw > 0 && raw < 400 ? 400 : raw;
                      onUpdateSettings({ screenBitrateKbps: nextKbps });
                    }}
                    className="w-full accent-white cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                    <span>{t('settings.autoLabel')}</span>
                    <span>1500 kbps</span>
                    <span>3000 kbps</span>
                    <span>6000 kbps</span>
                  </div>
                </div>

                {/* Manual FPS Cap & Downscale */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="settings-fps-cap"
                      className="block text-[11px] font-medium text-zinc-400"
                    >
                      {t('settings.customFpsLabel')}
                    </label>
                    <select
                      id="settings-fps-cap"
                      value={settings.screenFramerateCap}
                      onChange={(e) =>
                        onUpdateSettings({
                          screenFramerateCap: Number(e.target.value) as 0 | 15 | 24 | 30 | 60,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs font-mono text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                    >
                      <option value={0}>{t('settings.fpsAuto')}</option>
                      <option value={15}>15 fps ({t('settings.fpsUltraLight')})</option>
                      <option value={24}>24 fps</option>
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="settings-res-scale"
                      className="block text-[11px] font-medium text-zinc-400"
                    >
                      {t('settings.customScaleLabel')}
                    </label>
                    <select
                      id="settings-res-scale"
                      value={settings.screenResolutionScale}
                      onChange={(e) =>
                        onUpdateSettings({
                          screenResolutionScale: Number(e.target.value) as 1 | 1.33 | 2,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                    >
                      <option value={1}>{t('settings.scale100')}</option>
                      <option value={1.33}>{t('settings.scale75')}</option>
                      <option value={2}>{t('settings.scale50')}</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <ToggleRow
                  title={t('settings.adaptiveBitrateTitle')}
                  description={t('settings.adaptiveBitrateDesc')}
                  checked={settings.adaptiveBitrateEnabled}
                  onChange={(next) => onUpdateSettings({ adaptiveBitrateEnabled: next })}
                />

                <ToggleRow
                  title={t('settings.autoDetectGameTitle')}
                  description={t('settings.autoDetectGameDesc')}
                  checked={settings.autoDetectGame}
                  onChange={(next) => onUpdateSettings({ autoDetectGame: next })}
                />

                <ToggleRow
                  title={t('settings.hideSelfPreviewTitle')}
                  description={t('settings.hideSelfPreviewDesc')}
                  checked={settings.hideSelfPreview}
                  onChange={(next) => onUpdateSettings({ hideSelfPreview: next })}
                />

                <ToggleRow
                  title={t('settings.liteVisualTitle')}
                  description={t('settings.liteVisualDesc')}
                  checked={settings.liteVisualMode}
                  onChange={(next) => onUpdateSettings({ liteVisualMode: next })}
                />
              </div>
            </>
          )}

          {activeTab === 'audio' && (
            <div className="space-y-3">
              {/* Mic Gain 0-200% + Device + Live Test */}
              <div className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
                    {settings.micGainPercent === 0 ? (
                      <MicOff className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <Mic className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{t('settings.micGainTitle')}</span>
                  </div>
                  <span
                    className={`font-mono text-xs px-2 py-0.5 rounded border ${
                      settings.micGainPercent > 100
                        ? 'bg-amber-950/50 border-amber-600/40 text-amber-300 font-semibold'
                        : settings.micGainPercent === 0
                          ? 'bg-red-950/50 border-red-700/40 text-red-300'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-200'
                    }`}
                  >
                    {settings.micGainPercent}%
                  </span>
                </div>

                <div className="space-y-2">
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={settings.micGainPercent}
                    onChange={(e) =>
                      onUpdateSettings({ micGainPercent: Number(e.target.value) })
                    }
                    aria-label={t('settings.micGainTitle')}
                    className="w-full accent-white cursor-pointer"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 flex-wrap">
                      {micGainPresets.map((presetPct) => (
                        <button
                          key={presetPct}
                          type="button"
                          onClick={() => onUpdateSettings({ micGainPercent: presetPct })}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors ${
                            settings.micGainPercent === presetPct
                              ? 'bg-white text-black border-white font-semibold'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                          }`}
                        >
                          {presetPct}%
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-zinc-500">
                      {t('settings.micGainHint')}
                    </span>
                  </div>
                </div>

                {/* Microphone Device Picker */}
                <div className="space-y-1.5 pt-2 border-t border-zinc-800/70">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="settings-mic-device"
                      className="text-xs font-medium text-zinc-300"
                    >
                      {t('settings.micDeviceLabel')}
                    </label>
                    <button
                      type="button"
                      onClick={() => void refreshMicDevices()}
                      disabled={loadingDevices}
                      className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingDevices ? 'animate-spin' : ''}`} />
                      <span>{t('settings.refreshDevices')}</span>
                    </button>
                  </div>
                  <select
                    id="settings-mic-device"
                    value={settings.micDeviceId}
                    onChange={(e) => onUpdateSettings({ micDeviceId: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-md bg-zinc-950 border border-zinc-800 text-xs text-white focus:outline-none focus:border-zinc-600 cursor-pointer"
                  >
                    <option value="">{t('settings.micDeviceDefault')}</option>
                    {micDevices.map((dev, index) => (
                      <option key={dev.deviceId || `mic-${index}`} value={dev.deviceId}>
                        {dev.label || t('settings.micDeviceUnnamed', { num: index + 1 })}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Live Mic Test Meter */}
                <div className="space-y-2 pt-2 border-t border-zinc-800/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isTestingMic) {
                          stopMicTest();
                        } else {
                          void startMicTest();
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        isTestingMic
                          ? 'bg-red-600 text-white hover:bg-red-500'
                          : 'bg-white text-black hover:bg-zinc-200'
                      }`}
                    >
                      {isTestingMic ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>{t('settings.micTestStop')}</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span>{t('settings.micTestStart')}</span>
                        </>
                      )}
                    </button>

                    <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={monitorMicAudio}
                        onChange={(e) => setMonitorMicAudio(e.target.checked)}
                        className="accent-white rounded"
                      />
                      <span>{t('settings.micTestMonitor')}</span>
                    </label>
                  </div>

                  <div className="h-2.5 w-full rounded-full bg-zinc-900 border border-zinc-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-75 ${
                        micTestLevel > 82
                          ? 'bg-amber-400'
                          : micTestLevel > 5
                            ? 'bg-emerald-400'
                            : 'bg-zinc-700'
                      }`}
                      style={{ width: `${isTestingMic ? micTestLevel : 0}%` }}
                    />
                  </div>
                  {micTestError && (
                    <p className="text-[11px] text-red-400">{micTestError}</p>
                  )}
                </div>
              </div>

              {/* Screen Default Volume & SFX Volume */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-md bg-[#070709] border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="settings-default-screen-vol"
                      className="inline-flex items-center gap-1.5 font-semibold text-zinc-200"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{t('settings.defaultScreenVolLabel')}</span>
                    </label>
                    <span className="font-mono text-zinc-300">
                      {settings.defaultScreenVolumePercent}%
                    </span>
                  </div>
                  <input
                    id="settings-default-screen-vol"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.defaultScreenVolumePercent}
                    onChange={(e) =>
                      onUpdateSettings({
                        defaultScreenVolumePercent: Number(e.target.value),
                      })
                    }
                    className="w-full accent-white cursor-pointer"
                  />
                </div>

                <div className="p-3 rounded-md bg-[#070709] border border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="settings-sfx-vol"
                      className="inline-flex items-center gap-1.5 font-semibold text-zinc-200"
                    >
                      <Headphones className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{t('settings.sfxVolLabel')}</span>
                    </label>
                    <span className="font-mono text-zinc-300">
                      {settings.sfxVolumePercent}%
                    </span>
                  </div>
                  <input
                    id="settings-sfx-vol"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.sfxVolumePercent}
                    onChange={(e) =>
                      onUpdateSettings({ sfxVolumePercent: Number(e.target.value) })
                    }
                    className="w-full accent-white cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <ToggleRow
                  title={t('settings.micNoiseTitle')}
                  description={t('settings.micNoiseDesc')}
                  checked={settings.micNoiseSuppression}
                  onChange={(next) => onUpdateSettings({ micNoiseSuppression: next })}
                />
                <ToggleRow
                  title={t('settings.micEchoTitle')}
                  description={t('settings.micEchoDesc')}
                  checked={settings.micEchoCancellation}
                  onChange={(next) => onUpdateSettings({ micEchoCancellation: next })}
                />
                <ToggleRow
                  title={t('settings.micAgcTitle')}
                  description={t('settings.micAgcDesc')}
                  checked={settings.micAutoGainControl}
                  onChange={(next) => onUpdateSettings({ micAutoGainControl: next })}
                />
                <ToggleRow
                  title={t('settings.screenEchoGuardTitle')}
                  description={t('settings.screenEchoGuardDesc')}
                  checked={settings.screenAudioEchoGuard}
                  onChange={(next) => onUpdateSettings({ screenAudioEchoGuard: next })}
                />
                <div className="p-3 rounded-md bg-amber-950/35 border border-amber-500/35 space-y-1">
                  <div className="text-xs font-semibold text-amber-200">
                    {t('settings.externalEchoWarningTitle')}
                  </div>
                  <p className="text-[11px] text-amber-100/90 leading-relaxed">
                    {t('settings.externalEchoWarningDesc')}
                  </p>
                </div>
                <ToggleRow
                  title={t('settings.sfxTitle')}
                  description={t('settings.sfxDesc')}
                  checked={settings.soundEffectsEnabled}
                  onChange={(next) => onUpdateSettings({ soundEffectsEnabled: next })}
                />
              </div>
            </div>
          )}

          {!isQuickAccount && activeTab === 'appearance' && (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 space-y-3">
                <div>
                  <div className="text-sm font-semibold text-white">{t('settings.quickModes')}</div>
                  <p className="text-xs text-zinc-400">
                    {t('settings.quickModesDesc')}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeTheme('dark')}
                    className={`py-2 px-3 rounded-md border text-xs font-semibold transition-colors ${
                      activeTheme === 'dark'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {t('theme.dark')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('light')}
                    className={`py-2 px-3 rounded-md border text-xs font-semibold transition-colors ${
                      activeTheme === 'light'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {t('theme.light')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeTheme('cyber')}
                    className={`py-2 px-3 rounded-md border text-xs font-semibold transition-colors ${
                      activeTheme === 'cyber'
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {t('theme.cyber')}
                  </button>
                </div>

                {onOpenThemesStore && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenThemesStore();
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>{t('settings.openThemesStore40')}</span>
                  </button>
                )}
              </div>

              {onOpenFeedback && (
                <div className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">{t('settings.reportSectionTitle')}</div>
                    <p className="text-xs text-zinc-400">
                      {t('settings.reportSectionDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFeedback();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Bug className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t('settings.openReport')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'desktop' && (
            <div className="space-y-3.5">
              {isElectronDesktop && (
                <div className="p-3 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-emerald-300 flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{t('settings.desktopActiveNotice')}</span>
                </div>
              )}

              <div className="p-4 rounded-md bg-[#070709] border border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Laptop className="w-4 h-4 text-zinc-300 shrink-0" />
                      <span>{t('settings.downloadWinTitle')}</span>
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {t('settings.downloadWinDesc')}
                    </p>
                  </div>
                  <a
                    href={DESKTOP_RELEASES_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors shrink-0"
                  >
                    <span>GitHub Releases</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={DESKTOP_INSTALLER_EXE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('prompt.downloadInstaller')}</span>
                  </a>

                  <a
                    href={DESKTOP_PORTABLE_EXE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-md bg-zinc-900 border border-zinc-700 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('prompt.downloadPortable')}</span>
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-800/80">
                  <div className="flex items-start gap-2 text-[11px] text-zinc-400 leading-snug flex-1 min-w-[200px]">
                    <RefreshCw className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
                    <span>
                      <strong className="text-zinc-200">{t('settings.autoUpdateStrong')}</strong>{' '}
                      {t('settings.autoUpdateBody')}
                    </span>
                  </div>

                  {onCheckAppUpdate && (
                    <button
                      type="button"
                      disabled={checkingUpdate}
                      onClick={async () => {
                        setCheckingUpdate(true);
                        setUpdateCheckMessage(null);
                        try {
                          const status = await onCheckAppUpdate();
                          if (status === 'up-to-date') {
                            setUpdateCheckMessage(t('settings.upToDate'));
                          }
                        } finally {
                          setCheckingUpdate(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-700 text-[11px] font-semibold text-white hover:bg-zinc-800 transition-colors disabled:opacity-50 shrink-0"
                    >
                      <RefreshCw
                        className={`w-3 h-3 text-emerald-400 ${checkingUpdate ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {checkingUpdate ? t('settings.checkingUpdate') : t('settings.checkUpdateBtn')}
                      </span>
                    </button>
                  )}
                </div>

                {updateCheckMessage && (
                  <p className="text-[11px] text-emerald-300 font-medium">{updateCheckMessage}</p>
                )}
              </div>

              {isInstallable && !isInstalled && (
                <div className="p-3.5 rounded-md bg-[#070709] border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">{t('settings.pwaInstallTitle')}</div>
                    <p className="text-xs text-zinc-400">
                      {t('settings.pwaInstallDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePwaInstall()}
                    disabled={installingPwa}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{installingPwa ? t('settings.installing') : t('settings.installNow')}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-800/80 bg-[#0A0B0F] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onResetSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('settings.resetDefaults')}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-white text-black text-xs font-semibold hover:bg-zinc-200 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{t('common.done')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
