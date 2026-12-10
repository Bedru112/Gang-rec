import { useCallback, useEffect, useState } from 'react';
import type { AppTheme } from '../types/room';

const THEME_STORAGE_KEY = 'gangrec_theme_v1';

const THEME_COLORS: Record<AppTheme, string> = {
  dark: '#070709',
  light: '#f3f5f9',
  cyber: '#04060e',
};

function loadInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'cyber' || raw === 'dark') {
      return raw;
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
    meta.setAttribute('content', THEME_COLORS[theme]);
  }
}

export function useAppTheme() {
  const [theme, setThemeState] = useState<AppTheme>(() => {
    const initial = loadInitialTheme();
    applyThemeToDocument(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    applyThemeToDocument(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage write error
    }
  }, []);

  return { theme, setTheme };
}
