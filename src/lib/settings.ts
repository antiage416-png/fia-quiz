/** 사용자 설정. localStorage에 저장하며, 값이 깨져 있으면 항목별로 기본값을 쓴다. */
export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemePreference;
  /** 연속 정답(콤보) 효과음 */
  comboSound: boolean;
  /** 연속 정답(콤보) 애니메이션. 시스템의 '동작 줄이기'가 켜져 있으면 이 값과 관계없이 움직이지 않는다. */
  comboAnimation: boolean;
}

export const SETTINGS_KEY = 'fia-quiz:settings:v1';

export const DEFAULT_SETTINGS: Settings = { theme: 'system', comboSound: true, comboAnimation: true };

export const THEME_LABELS: Record<ThemePreference, string> = { system: '시스템', light: '라이트', dark: '다크' };

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (typeof data !== 'object' || data === null) return { ...DEFAULT_SETTINGS };
  const d = data as Record<string, unknown>;
  return {
    theme: THEMES.includes(d.theme as ThemePreference) ? (d.theme as ThemePreference) : DEFAULT_SETTINGS.theme,
    comboSound: typeof d.comboSound === 'boolean' ? d.comboSound : DEFAULT_SETTINGS.comboSound,
    comboAnimation: typeof d.comboAnimation === 'boolean' ? d.comboAnimation : DEFAULT_SETTINGS.comboAnimation,
  };
}

export function resolveTheme(theme: ThemePreference, systemPrefersDark: boolean): 'light' | 'dark' {
  return theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme;
}

export type SettingsAction = { type: 'SET'; patch: Partial<Settings> };

export function settingsReducer(state: Settings, action: SettingsAction): Settings {
  switch (action.type) {
    case 'SET':
      return { ...state, ...action.patch };
  }
}
