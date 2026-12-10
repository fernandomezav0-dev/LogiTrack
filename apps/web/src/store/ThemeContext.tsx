import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type WebTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: WebTheme;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (next: WebTheme) => void;
}

const STORAGE_KEY = 'logitrack_web_theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialTheme(): WebTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<WebTheme>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    const isDark = theme === 'dark';
    root.classList.add('theme-switching');
    root.classList.toggle('dark', isDark);
    void document.body.offsetHeight;
    const meta = document.getElementById('meta-theme-color');
    if (meta) {
      meta.setAttribute('content', isDark ? '#000000' : '#FFFFFF');
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      root.classList.remove('theme-switching');
    }, 40);
    return () => {
      window.clearTimeout(timer);
      root.classList.remove('theme-switching');
    };
  }, [theme]);

  const setTheme = useCallback((next: WebTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        toggleTheme,
        setTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme debe usarse dentro de ThemeProvider');
  return ctx;
}
