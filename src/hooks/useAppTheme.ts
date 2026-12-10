import { useCallback, useEffect, useState } from 'react';
import { BUILTIN_THEME_IDS, getThemeDefinition } from '../data/themesCatalog';
import { ALL_APP_THEMES, type AppTheme } from '../types/room';

const THEME_STORAGE_KEY = 'gangrec_theme_v1';
const INSTALLED_THEMES_STORAGE_KEY = 'gangrec_installed_themes_v1';

function isValidTheme(val: unknown): val is AppTheme {
  return typeof val === 'string' && (ALL_APP_THEMES as string[]).includes(val);
}

function loadInstalledThemes(): AppTheme[] {
  const base = [...BUILTIN_THEME_IDS];
  if (typeof window === 'undefined') return base;
  try {
    const raw = localStorage.getItem(INSTALLED_THEMES_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return base;
    const set = new Set<AppTheme>(base);
    for (const item of parsed) {
      if (isValidTheme(item)) {
        set.add(item);
      }
    }
    return Array.from(set);
  } catch {
    return base;
  }
}

function loadInitialTheme(installed: AppTheme[]): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidTheme(raw)) {
      if (installed.includes(raw) || BUILTIN_THEME_IDS.includes(raw)) {
        return raw;
      }
    }
  } catch {
    // ignore storage read error
  }
  return 'dark';
}

function applyThemeToDocument(theme: AppTheme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', getThemeDefinition(theme).themeColor);
  }
}

export function useAppTheme() {
  const [installedThemes, setInstalledThemes] = useState<AppTheme[]>(() => loadInstalledThemes());
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const initialInstalled = loadInstalledThemes();
    const initial = loadInitialTheme(initialInstalled);
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    applyThemeToDocument(next);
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
  }, []);

  const installTheme = useCallback(
    (target: AppTheme, applyImmediately = true) => {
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
        applyThemeToDocument(target);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, target);
        } catch {
          // ignore
        }
      }
    },
    []
  );

  const uninstallTheme = useCallback(
    (target: AppTheme) => {
      if (BUILTIN_THEME_IDS.includes(target)) return;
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
        applyThemeToDocument('dark');
        try {
          localStorage.setItem(THEME_STORAGE_KEY, 'dark');
        } catch {
          // ignore
        }
        return 'dark';
      });
    },
    []
  );

  return {
    theme,
    installedThemes,
    setTheme,
    installTheme,
    uninstallTheme,
  };
}
