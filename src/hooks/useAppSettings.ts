import { useCallback, useEffect, useState } from 'react';
import type {
  AppSettings,
  PerformanceMode,
  ScreenFocusMode,
  ScreenQualityPreset,
  VideoCodecPreference,
} from '../types/room';
import { setSoundsEnabled, setSoundsVolume } from '../utils/sounds';

const SETTINGS_STORAGE_KEY = 'gangrec_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  performanceMode: 'balanced',
  defaultScreenQuality: '720p30',
  screenFocus: 'balanced',
  preferredCodec: 'vp8',
  screenBitrateKbps: 0,
  screenFramerateCap: 0,
  screenResolutionScale: 1,
  adaptiveBitrateEnabled: true,
  autoDetectGame: true,
  hideSelfPreview: true,
  liteVisualMode: false,
  micGainPercent: 100,
  micDeviceId: 'default',
  micNoiseSuppression: true,
  micEchoCancellation: true,
  micAutoGainControl: true,
  screenAudioEchoGuard: true,
  defaultScreenVolumePercent: 85,
  sfxVolumePercent: 85,
  soundEffectsEnabled: true,
};

const VALID_QUALITIES: ScreenQualityPreset[] = ['480p24', '720p30', '720p60', '1080p30', '1080p60'];
const VALID_MODES: PerformanceMode[] = ['lite', 'balanced', 'ultra'];
const VALID_FOCUS: ScreenFocusMode[] = ['balanced', 'detail', 'motion'];
const VALID_CODECS: VideoCodecPreference[] = ['vp8', 'h264', 'vp9'];
const VALID_FPS_CAPS = [0, 15, 24, 30, 60] as const;
const VALID_SCALES = [1, 1.33, 2] as const;

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const rawBitrate = Number(parsed.screenBitrateKbps);
    const screenBitrateKbps =
      Number.isFinite(rawBitrate) && rawBitrate >= 400 && rawBitrate <= 8000
        ? Math.round(rawBitrate)
        : 0;
    const screenFramerateCap = VALID_FPS_CAPS.includes(
      parsed.screenFramerateCap as AppSettings['screenFramerateCap']
    )
      ? (parsed.screenFramerateCap as AppSettings['screenFramerateCap'])
      : DEFAULT_APP_SETTINGS.screenFramerateCap;
    const screenResolutionScale = VALID_SCALES.includes(
      parsed.screenResolutionScale as AppSettings['screenResolutionScale']
    )
      ? (parsed.screenResolutionScale as AppSettings['screenResolutionScale'])
      : DEFAULT_APP_SETTINGS.screenResolutionScale;

    return {
      performanceMode: VALID_MODES.includes(parsed.performanceMode as PerformanceMode)
        ? (parsed.performanceMode as PerformanceMode)
        : DEFAULT_APP_SETTINGS.performanceMode,
      defaultScreenQuality: VALID_QUALITIES.includes(
        parsed.defaultScreenQuality as ScreenQualityPreset
      )
        ? (parsed.defaultScreenQuality as ScreenQualityPreset)
        : DEFAULT_APP_SETTINGS.defaultScreenQuality,
      screenFocus: VALID_FOCUS.includes(parsed.screenFocus as ScreenFocusMode)
        ? (parsed.screenFocus as ScreenFocusMode)
        : DEFAULT_APP_SETTINGS.screenFocus,
      preferredCodec: VALID_CODECS.includes(parsed.preferredCodec as VideoCodecPreference)
        ? (parsed.preferredCodec as VideoCodecPreference)
        : DEFAULT_APP_SETTINGS.preferredCodec,
      screenBitrateKbps,
      screenFramerateCap,
      screenResolutionScale,
      adaptiveBitrateEnabled:
        typeof parsed.adaptiveBitrateEnabled === 'boolean'
          ? parsed.adaptiveBitrateEnabled
          : DEFAULT_APP_SETTINGS.adaptiveBitrateEnabled,
      autoDetectGame:
        typeof parsed.autoDetectGame === 'boolean'
          ? parsed.autoDetectGame
          : DEFAULT_APP_SETTINGS.autoDetectGame,
      hideSelfPreview:
        typeof parsed.hideSelfPreview === 'boolean'
          ? parsed.hideSelfPreview
          : DEFAULT_APP_SETTINGS.hideSelfPreview,
      liteVisualMode:
        typeof parsed.liteVisualMode === 'boolean'
          ? parsed.liteVisualMode
          : DEFAULT_APP_SETTINGS.liteVisualMode,
      micGainPercent: clampNumber(
        parsed.micGainPercent,
        0,
        200,
        DEFAULT_APP_SETTINGS.micGainPercent
      ),
      micDeviceId:
        typeof parsed.micDeviceId === 'string' && parsed.micDeviceId.trim()
          ? parsed.micDeviceId.trim()
          : DEFAULT_APP_SETTINGS.micDeviceId,
      micNoiseSuppression:
        typeof parsed.micNoiseSuppression === 'boolean'
          ? parsed.micNoiseSuppression
          : DEFAULT_APP_SETTINGS.micNoiseSuppression,
      micEchoCancellation:
        typeof parsed.micEchoCancellation === 'boolean'
          ? parsed.micEchoCancellation
          : DEFAULT_APP_SETTINGS.micEchoCancellation,
      micAutoGainControl:
        typeof parsed.micAutoGainControl === 'boolean'
          ? parsed.micAutoGainControl
          : DEFAULT_APP_SETTINGS.micAutoGainControl,
      screenAudioEchoGuard:
        typeof parsed.screenAudioEchoGuard === 'boolean'
          ? parsed.screenAudioEchoGuard
          : DEFAULT_APP_SETTINGS.screenAudioEchoGuard,
      defaultScreenVolumePercent: clampNumber(
        parsed.defaultScreenVolumePercent,
        0,
        100,
        DEFAULT_APP_SETTINGS.defaultScreenVolumePercent
      ),
      sfxVolumePercent: clampNumber(
        parsed.sfxVolumePercent,
        0,
        100,
        DEFAULT_APP_SETTINGS.sfxVolumePercent
      ),
      soundEffectsEnabled:
        typeof parsed.soundEffectsEnabled === 'boolean'
          ? parsed.soundEffectsEnabled
          : DEFAULT_APP_SETTINGS.soundEffectsEnabled,
    };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(() => loadStoredSettings());

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage write error
    }
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('gang-perf-lite', settings.liteVisualMode);
    }
    setSoundsEnabled(settings.soundEffectsEnabled);
    setSoundsVolume(settings.sfxVolumePercent / 100);
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      ...(patch.micGainPercent !== undefined
        ? { micGainPercent: clampNumber(patch.micGainPercent, 0, 200, prev.micGainPercent) }
        : {}),
      ...(patch.defaultScreenVolumePercent !== undefined
        ? {
            defaultScreenVolumePercent: clampNumber(
              patch.defaultScreenVolumePercent,
              0,
              100,
              prev.defaultScreenVolumePercent
            ),
          }
        : {}),
      ...(patch.sfxVolumePercent !== undefined
        ? {
            sfxVolumePercent: clampNumber(
              patch.sfxVolumePercent,
              0,
              100,
              prev.sfxVolumePercent
            ),
          }
        : {}),
    }));
  }, []);

  const applyPerformancePreset = useCallback((mode: PerformanceMode) => {
    setSettings((prev) => {
      if (mode === 'lite') {
        return {
          ...prev,
          performanceMode: 'lite',
          defaultScreenQuality: '480p24',
          screenFocus: 'motion',
          preferredCodec: 'h264',
          screenBitrateKbps: 0,
          screenFramerateCap: 0,
          screenResolutionScale: 1,
          adaptiveBitrateEnabled: true,
          hideSelfPreview: true,
          liteVisualMode: true,
        };
      }
      if (mode === 'ultra') {
        return {
          ...prev,
          performanceMode: 'ultra',
          defaultScreenQuality: '1080p60',
          screenFocus: 'balanced',
          preferredCodec: 'h264',
          screenBitrateKbps: 0,
          screenFramerateCap: 0,
          screenResolutionScale: 1,
          adaptiveBitrateEnabled: true,
          hideSelfPreview: true,
          liteVisualMode: false,
        };
      }
      return {
        ...prev,
        performanceMode: 'balanced',
        defaultScreenQuality: '720p30',
        screenFocus: 'balanced',
        preferredCodec: 'vp8',
        screenBitrateKbps: 0,
        screenFramerateCap: 0,
        screenResolutionScale: 1,
        adaptiveBitrateEnabled: true,
        hideSelfPreview: true,
        liteVisualMode: false,
      };
    });
  }, []);

  const replaceSettings = useCallback((incoming: Partial<AppSettings> | null | undefined) => {
    if (!incoming || typeof incoming !== 'object') return;
    setSettings((prev) => {
      const rawBitrate = Number(incoming.screenBitrateKbps);
      const screenBitrateKbps =
        incoming.screenBitrateKbps !== undefined
          ? Number.isFinite(rawBitrate) && rawBitrate >= 400 && rawBitrate <= 8000
            ? Math.round(rawBitrate)
            : 0
          : prev.screenBitrateKbps;
      return {
        performanceMode: VALID_MODES.includes(incoming.performanceMode as PerformanceMode)
          ? (incoming.performanceMode as PerformanceMode)
          : prev.performanceMode,
        defaultScreenQuality: VALID_QUALITIES.includes(
          incoming.defaultScreenQuality as ScreenQualityPreset
        )
          ? (incoming.defaultScreenQuality as ScreenQualityPreset)
          : prev.defaultScreenQuality,
        screenFocus: VALID_FOCUS.includes(incoming.screenFocus as ScreenFocusMode)
          ? (incoming.screenFocus as ScreenFocusMode)
          : prev.screenFocus,
        preferredCodec: VALID_CODECS.includes(incoming.preferredCodec as VideoCodecPreference)
          ? (incoming.preferredCodec as VideoCodecPreference)
          : prev.preferredCodec,
        screenBitrateKbps,
        screenFramerateCap: VALID_FPS_CAPS.includes(
          incoming.screenFramerateCap as AppSettings['screenFramerateCap']
        )
          ? (incoming.screenFramerateCap as AppSettings['screenFramerateCap'])
          : prev.screenFramerateCap,
        screenResolutionScale: VALID_SCALES.includes(
          incoming.screenResolutionScale as AppSettings['screenResolutionScale']
        )
          ? (incoming.screenResolutionScale as AppSettings['screenResolutionScale'])
          : prev.screenResolutionScale,
        adaptiveBitrateEnabled:
          typeof incoming.adaptiveBitrateEnabled === 'boolean'
            ? incoming.adaptiveBitrateEnabled
            : prev.adaptiveBitrateEnabled,
        autoDetectGame:
          typeof incoming.autoDetectGame === 'boolean'
            ? incoming.autoDetectGame
            : prev.autoDetectGame,
        hideSelfPreview:
          typeof incoming.hideSelfPreview === 'boolean'
            ? incoming.hideSelfPreview
            : prev.hideSelfPreview,
        liteVisualMode:
          typeof incoming.liteVisualMode === 'boolean'
            ? incoming.liteVisualMode
            : prev.liteVisualMode,
        micGainPercent:
          incoming.micGainPercent !== undefined
            ? clampNumber(incoming.micGainPercent, 0, 200, prev.micGainPercent)
            : prev.micGainPercent,
        micDeviceId:
          typeof incoming.micDeviceId === 'string' && incoming.micDeviceId.trim()
            ? incoming.micDeviceId.trim()
            : prev.micDeviceId,
        micNoiseSuppression:
          typeof incoming.micNoiseSuppression === 'boolean'
            ? incoming.micNoiseSuppression
            : prev.micNoiseSuppression,
        micEchoCancellation:
          typeof incoming.micEchoCancellation === 'boolean'
            ? incoming.micEchoCancellation
            : prev.micEchoCancellation,
        micAutoGainControl:
          typeof incoming.micAutoGainControl === 'boolean'
            ? incoming.micAutoGainControl
            : prev.micAutoGainControl,
        screenAudioEchoGuard:
          typeof incoming.screenAudioEchoGuard === 'boolean'
            ? incoming.screenAudioEchoGuard
            : prev.screenAudioEchoGuard,
        defaultScreenVolumePercent:
          incoming.defaultScreenVolumePercent !== undefined
            ? clampNumber(incoming.defaultScreenVolumePercent, 0, 100, prev.defaultScreenVolumePercent)
            : prev.defaultScreenVolumePercent,
        sfxVolumePercent:
          incoming.sfxVolumePercent !== undefined
            ? clampNumber(incoming.sfxVolumePercent, 0, 100, prev.sfxVolumePercent)
            : prev.sfxVolumePercent,
        soundEffectsEnabled:
          typeof incoming.soundEffectsEnabled === 'boolean'
            ? incoming.soundEffectsEnabled
            : prev.soundEffectsEnabled,
      };
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_APP_SETTINGS);
  }, []);

  return {
    settings,
    updateSettings,
    applyPerformancePreset,
    replaceSettings,
    resetSettings,
  };
}
