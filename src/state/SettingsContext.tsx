import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { useMediaQuery } from '../components/useMediaQuery';
import {
  parseSettings,
  resolveTheme,
  SETTINGS_KEY,
  settingsReducer,
  type Settings,
} from '../lib/settings';

interface SettingsContextValue {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  /** 실제로 적용 중인 테마 */
  appliedTheme: 'light' | 'dark';
  /** 시스템 '동작 줄이기' 설정 */
  reducedMotion: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function loadSettings(): Settings {
  try {
    return parseSettings(window.localStorage.getItem(SETTINGS_KEY));
  } catch {
    return parseSettings(null);
  }
}

/** 테마 색(브라우저 UI)과 html 클래스를 맞춘다. index.html의 초기 스크립트와 같은 규칙이다. */
function applyTheme(theme: 'light' | 'dark') {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#020617' : '#f8fafc');
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, dispatch] = useReducer(settingsReducer, undefined, loadSettings);
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const appliedTheme = resolveTheme(settings.theme, systemDark);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // 저장이 막힌 환경에서는 이번 세션에만 적용된다.
    }
  }, [settings]);

  useEffect(() => applyTheme(appliedTheme), [appliedTheme]);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, update: (patch) => dispatch({ type: 'SET', patch }), appliedTheme, reducedMotion }),
    [settings, appliedTheme, reducedMotion],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings는 SettingsProvider 안에서만 쓸 수 있습니다.');
  return ctx;
}
