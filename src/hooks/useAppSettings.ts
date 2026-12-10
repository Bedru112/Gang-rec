import { useCallback, useEffect, useState } from 'react';
import type {
  AppSettings,
  PerformanceMode,
  ScreenFocusMode,
  ScreenQualityPreset,
  VideoCodecPreference,
} from '../types/room';
import { setSoundsEnabled } from '../utils/sounds';

const SETTINGS_STORAGE_KEY = 'gangrec_settings_v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  performanceMode: 'balanced',
  defaultScreenQuality: '720p30',
  screenFocus: 'balanced',
  preferredCodec: 'vp8',
  hideSelfPreview: true,
  liteVisualMode: false,
  micNoiseSuppression: true,
  micEchoCancellation: true,
  micAutoGainControl: true,
  soundEffectsEnabled: true,
};

const VALID_QUALITIES: ScreenQualityPreset[] = ['480p24', '720p30', '720p60', '1080p30', '1080p60'];
const VALID_MODES: PerformanceMode[] = ['lite', 'balanced', 'ultra'];
const VALID_FOCUS: ScreenFocusMode[] = ['balanced', 'detail', 'motion'];
const VALID_CODECS: VideoCodecPreference[] = ['vp8', 'h264', 'vp9'];

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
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
      hideSelfPreview:
        typeof parsed.hideSelfPreview === 'boolean'
          ? parsed.hideSelfPreview
          : DEFAULT_APP_SETTINGS.hideSelfPreview,
      liteVisualMode:
        typeof parsed.liteVisualMode === 'boolean'
          ? parsed.liteVisualMode
          : DEFAULT_APP_SETTINGS.liteVisualMode,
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
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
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
        hideSelfPreview: true,
        liteVisualMode: false,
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
    resetSettings,
  };
}
