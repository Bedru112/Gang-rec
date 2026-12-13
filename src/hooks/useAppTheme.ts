import { useCallback, useEffect, useState } from 'react';
import { BUILTIN_THEME_IDS, getContrastingInkColor, getThemeDefinition } from '../data/themesCatalog';
import {
  ALL_APP_THEMES,
  isCustomThemeId,
  type AnyAppTheme,
  type AppTheme,
  type CustomThemeDefinition,
  type CustomThemeId,
} from '../types/room';

const THEME_STORAGE_KEY = 'gangrec_theme_v1';
const INSTALLED_THEMES_STORAGE_KEY = 'gangrec_installed_themes_v1';
const CUSTOM_THEMES_STORAGE_KEY = 'gangrec_custom_themes_v1';
const MAX_CUSTOM_THEMES = 12;

const CUSTOM_CSS_VAR_KEYS = [
  '--t-bg',
  '--t-bg-img',
  '--t-bg-size',
  '--t-surface',
  '--t-950',
  '--t-900',
  '--t-800',
  '--t-hover',
  '--t-border',
  '--t-cta',
  '--t-cta-hover',
  '--t-cta-ink',
  '--t-text',
  '--t-muted',
  '--t-subtle',
] as const;

function sanitizeHex6(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = sanitizeHex6(hex, '#090a0d').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixHexColors(hexA: string, hexB: string, ratioB: number): string {
  const clamped = Math.max(0, Math.min(1, ratioB));
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function isValidBuiltInTheme(val: unknown): val is AppTheme {
  return typeof val === 'string' && (ALL_APP_THEMES as string[]).includes(val);
}

function sanitizeCustomThemeEntry(raw: unknown): CustomThemeDefinition | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isCustomThemeId(obj.id)) return null;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 28) : '';
  if (!name) return null;
  const isLight = Boolean(obj.isLight);
  const now = Date.now();
  return {
    id: obj.id,
    name,
    tagline:
      typeof obj.tagline === 'string' && obj.tagline.trim()
        ? obj.tagline.trim().slice(0, 40)
        : 'Tema personalizado',
    badge:
      typeof obj.badge === 'string' && obj.badge.trim()
        ? obj.badge.trim().slice(0, 14)
        : 'Beta',
    isLight,
    bg: sanitizeHex6(obj.bg, isLight ? '#f4f6fa' : '#090a0d'),
    surface: sanitizeHex6(obj.surface, isLight ? '#ffffff' : '#12131a'),
    border: sanitizeHex6(obj.border, isLight ? '#cbd5e1' : '#2e3244'),
    text: sanitizeHex6(obj.text, isLight ? '#0f172a' : '#f4f4f5'),
    accent: sanitizeHex6(obj.accent, '#38bdf8'),
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
  };
}

function loadCustomThemes(): CustomThemeDefinition[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const list: CustomThemeDefinition[] = [];
    for (const item of parsed) {
      const clean = sanitizeCustomThemeEntry(item);
      if (clean && !seen.has(clean.id)) {
        seen.add(clean.id);
        list.push(clean);
      }
      if (list.length >= MAX_CUSTOM_THEMES) break;
    }
    return list;
  } catch {
    return [];
  }
}

function persistCustomThemes(list: CustomThemeDefinition[]): void {
  try {
    localStorage.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function loadInstalledThemes(customThemes: CustomThemeDefinition[]): AnyAppTheme[] {
  const base: AnyAppTheme[] = [...BUILTIN_THEME_IDS];
  if (typeof window === 'undefined') return base;
  const customIds = new Set(customThemes.map((c) => c.id));
  try {
    const raw = localStorage.getItem(INSTALLED_THEMES_STORAGE_KEY);
    const set = new Set<AnyAppTheme>(base);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (isValidBuiltInTheme(item)) {
            set.add(item);
          } else if (isCustomThemeId(item) && customIds.has(item)) {
            set.add(item);
          }
        }
      }
    }
    for (const c of customThemes) {
      set.add(c.id);
    }
    return Array.from(set);
  } catch {
    for (const c of customThemes) {
      base.push(c.id);
    }
    return base;
  }
}

function loadInitialTheme(
  installed: AnyAppTheme[],
  customThemes: CustomThemeDefinition[]
): AnyAppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidBuiltInTheme(raw)) {
      if (installed.includes(raw) || BUILTIN_THEME_IDS.includes(raw)) {
        return raw;
      }
    }
    if (isCustomThemeId(raw) && customThemes.some((c) => c.id === raw)) {
      return raw;
    }
  } catch {
    // ignore storage read error
  }
  return 'dark';
}

function clearCustomCssVariables(root: HTMLElement): void {
  for (const key of CUSTOM_CSS_VAR_KEYS) {
    root.style.removeProperty(key);
  }
  delete root.dataset.themeLight;
}

export function applyAppThemeToDocument(
  theme: AnyAppTheme,
  customThemes: CustomThemeDefinition[] = []
) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const custom = isCustomThemeId(theme)
    ? customThemes.find((item) => item.id === theme)
    : undefined;

  if (custom) {
    const [ar, ag, ab] = hexToRgb(custom.accent);
    const [br, bg, bb] = hexToRgb(custom.border);
    const shadeTarget = custom.isLight ? '#000000' : '#ffffff';
    const subtleBg = mixHexColors(custom.bg, custom.surface, 0.45);
    const card900 = mixHexColors(custom.surface, custom.text, custom.isLight ? 0.06 : 0.07);
    const card800 = mixHexColors(custom.surface, custom.text, custom.isLight ? 0.12 : 0.12);
    const hoverColor = mixHexColors(custom.surface, custom.text, custom.isLight ? 0.18 : 0.18);
    const ctaHover = mixHexColors(custom.accent, shadeTarget, 0.14);
    const mutedText = mixHexColors(custom.text, custom.bg, 0.28);
    const subtleText = mixHexColors(custom.text, custom.bg, 0.48);

    root.dataset.theme = 'custom';
    root.dataset.themeLight = custom.isLight ? 'true' : 'false';
    root.style.setProperty('--t-bg', custom.bg);
    root.style.setProperty(
      '--t-bg-img',
      `radial-gradient(circle at 14% 12%, rgba(${ar}, ${ag}, ${ab}, ${custom.isLight ? 0.11 : 0.16}), transparent 44%), radial-gradient(circle at 86% 20%, rgba(${br}, ${bg}, ${bb}, ${custom.isLight ? 0.12 : 0.14}), transparent 46%)`
    );
    root.style.setProperty('--t-bg-size', '100% 100%, 100% 100%');
    root.style.setProperty('--t-surface', custom.surface);
    root.style.setProperty('--t-950', subtleBg);
    root.style.setProperty('--t-900', card900);
    root.style.setProperty('--t-800', card800);
    root.style.setProperty('--t-hover', hoverColor);
    root.style.setProperty('--t-border', custom.border);
    root.style.setProperty('--t-cta', custom.accent);
    root.style.setProperty('--t-cta-hover', ctaHover);
    root.style.setProperty('--t-cta-ink', getContrastingInkColor(custom.accent));
    root.style.setProperty('--t-text', custom.text);
    root.style.setProperty('--t-muted', mutedText);
    root.style.setProperty('--t-subtle', subtleText);
  } else {
    clearCustomCssVariables(root);
    root.dataset.theme = isCustomThemeId(theme) ? 'dark' : theme;
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', getThemeDefinition(theme, customThemes).themeColor);
  }
}

export interface CustomThemeDraftInput {
  id?: CustomThemeId;
  name: string;
  tagline: string;
  badge: string;
  isLight: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  accent: string;
}

export function useAppTheme() {
  const [customThemes, setCustomThemes] = useState<CustomThemeDefinition[]>(() =>
    loadCustomThemes()
  );
  const [installedThemes, setInstalledThemes] = useState<AnyAppTheme[]>(() =>
    loadInstalledThemes(loadCustomThemes())
  );
  const [theme, setThemeState] = useState<AnyAppTheme>(() => {
    const initialCustom = loadCustomThemes();
    const initialInstalled = loadInstalledThemes(initialCustom);
    const initial = loadInitialTheme(initialInstalled, initialCustom);
    applyAppThemeToDocument(initial, initialCustom);
    return initial;
  });

  useEffect(() => {
    applyAppThemeToDocument(theme, customThemes);
  }, [theme, customThemes]);

  const setTheme = useCallback(
    (next: AnyAppTheme) => {
      setThemeState(next);
      applyAppThemeToDocument(next, customThemes);
      setInstalledThemes((prev) => {
        if (prev.includes(next)) return prev;
        const updated = [...prev, next];
        try {
          localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage write error
      }
    },
    [customThemes]
  );

  const installTheme = useCallback(
    (target: AnyAppTheme, applyImmediately = true) => {
      setInstalledThemes((prev) => {
        if (prev.includes(target)) return prev;
        const updated = [...prev, target];
        try {
          localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      if (applyImmediately) {
        setThemeState(target);
        applyAppThemeToDocument(target, customThemes);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, target);
        } catch {
          // ignore
        }
      }
    },
    [customThemes]
  );

  const deleteCustomTheme = useCallback((target: CustomThemeId) => {
    setCustomThemes((prev) => {
      const updated = prev.filter((item) => item.id !== target);
      persistCustomThemes(updated);
      return updated;
    });
    setInstalledThemes((prev) => {
      const updated = prev.filter((id) => id !== target);
      try {
        localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
    setThemeState((curr) => {
      if (curr !== target) return curr;
      applyAppThemeToDocument('dark', []);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      } catch {
        // ignore
      }
      return 'dark';
    });
  }, []);

  const uninstallTheme = useCallback(
    (target: AnyAppTheme) => {
      if (BUILTIN_THEME_IDS.includes(target as AppTheme)) return;
      if (isCustomThemeId(target)) {
        deleteCustomTheme(target);
        return;
      }
      setInstalledThemes((prev) => {
        const updated = prev.filter((id) => id !== target);
        try {
          localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      setThemeState((curr) => {
        if (curr !== target) return curr;
        applyAppThemeToDocument('dark', customThemes);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, 'dark');
        } catch {
          // ignore
        }
        return 'dark';
      });
    },
    [customThemes, deleteCustomTheme]
  );

  const saveCustomTheme = useCallback(
    (draft: CustomThemeDraftInput): CustomThemeDefinition => {
      const now = Date.now();
      const targetId: CustomThemeId =
        draft.id && isCustomThemeId(draft.id)
          ? draft.id
          : (`custom:${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}` as CustomThemeId);

      const cleanEntry: CustomThemeDefinition = {
        id: targetId,
        name: draft.name.trim().slice(0, 28) || 'Meu Tema',
        tagline: draft.tagline.trim().slice(0, 40) || 'Tema personalizado',
        badge: draft.badge.trim().slice(0, 14) || 'Beta',
        isLight: Boolean(draft.isLight),
        bg: sanitizeHex6(draft.bg, draft.isLight ? '#f4f6fa' : '#090a0d'),
        surface: sanitizeHex6(draft.surface, draft.isLight ? '#ffffff' : '#12131a'),
        border: sanitizeHex6(draft.border, draft.isLight ? '#cbd5e1' : '#2e3244'),
        text: sanitizeHex6(draft.text, draft.isLight ? '#0f172a' : '#f4f4f5'),
        accent: sanitizeHex6(draft.accent, '#38bdf8'),
        createdAt: now,
        updatedAt: now,
      };

      let nextCustomList: CustomThemeDefinition[] = [];
      setCustomThemes((prev) => {
        const existingIndex = prev.findIndex((item) => item.id === targetId);
        if (existingIndex >= 0) {
          nextCustomList = prev.map((item, idx) =>
            idx === existingIndex ? { ...cleanEntry, createdAt: item.createdAt } : item
          );
        } else {
          nextCustomList = [cleanEntry, ...prev].slice(0, MAX_CUSTOM_THEMES);
        }
        persistCustomThemes(nextCustomList);
        return nextCustomList;
      });

      setInstalledThemes((prev) => {
        const updated = prev.includes(targetId) ? prev : [targetId, ...prev];
        try {
          localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });

      setThemeState(targetId);
      applyAppThemeToDocument(targetId, nextCustomList.length ? nextCustomList : [cleanEntry]);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, targetId);
      } catch {
        // ignore
      }

      return cleanEntry;
    },
    []
  );

  const syncThemeState = useCallback(
    (nextTheme?: AnyAppTheme | null, nextCustomThemes?: CustomThemeDefinition[]) => {
      let resolvedCustom = customThemes;
      if (Array.isArray(nextCustomThemes)) {
        const cleaned: CustomThemeDefinition[] = [];
        const seen = new Set<string>();
        for (const item of nextCustomThemes) {
          const entry = sanitizeCustomThemeEntry(item);
          if (entry && !seen.has(entry.id)) {
            seen.add(entry.id);
            cleaned.push(entry);
          }
          if (cleaned.length >= MAX_CUSTOM_THEMES) break;
        }
        resolvedCustom = cleaned;
        setCustomThemes(cleaned);
        persistCustomThemes(cleaned);
        setInstalledThemes((prev) => {
          const base = prev.filter((id) => !isCustomThemeId(id));
          const updated = Array.from(new Set<AnyAppTheme>([...base, ...cleaned.map((c) => c.id)]));
          try {
            localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
          } catch {
            // ignore
          }
          return updated;
        });
      }

      if (nextTheme) {
        const validBuiltIn = isValidBuiltInTheme(nextTheme);
        const validCustom =
          isCustomThemeId(nextTheme) && resolvedCustom.some((c) => c.id === nextTheme);
        if (validBuiltIn || validCustom) {
          setThemeState(nextTheme);
          applyAppThemeToDocument(nextTheme, resolvedCustom);
          setInstalledThemes((prev) => {
            if (prev.includes(nextTheme)) return prev;
            const updated = [...prev, nextTheme];
            try {
              localStorage.setItem(INSTALLED_THEMES_STORAGE_KEY, JSON.stringify(updated));
            } catch {
              // ignore
            }
            return updated;
          });
          try {
            localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
          } catch {
            // ignore
          }
        }
      }
    },
    [customThemes]
  );

  return {
    theme,
    installedThemes,
    customThemes,
    setTheme,
    installTheme,
    uninstallTheme,
    saveCustomTheme,
    deleteCustomTheme,
    syncThemeState,
  };
}
