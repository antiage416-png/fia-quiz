import { describe, expect, it } from 'vitest';
import { comboMessage, comboTones, isCombo } from './combo';
import { DEFAULT_SETTINGS, parseSettings, resolveTheme, settingsReducer } from './settings';

describe('parseSettings', () => {
  it('저장된 값이 없거나 깨져 있으면 기본값', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{broken')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('42')).toEqual(DEFAULT_SETTINGS);
  });
  it('항목별로 올바른 값만 쓰고 나머지는 기본값', () => {
    expect(parseSettings('{"theme":"dark","comboSound":false,"comboAnimation":"yes"}')).toEqual({
      theme: 'dark',
      comboSound: false,
      comboAnimation: true,
    });
    expect(parseSettings('{"theme":"blue"}').theme).toBe('system');
  });
});

describe('resolveTheme', () => {
  it('시스템 설정을 따르거나 수동 값을 우선한다', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});

describe('settingsReducer', () => {
  it('일부 항목만 바꾼다', () => {
    expect(settingsReducer(DEFAULT_SETTINGS, { type: 'SET', patch: { comboSound: false } })).toEqual({
      ...DEFAULT_SETTINGS,
      comboSound: false,
    });
  });
});

describe('combo', () => {
  it('3연속부터 콤보', () => {
    expect(isCombo(2)).toBe(false);
    expect(isCombo(3)).toBe(true);
    expect(comboMessage(2)).toBeNull();
    expect(comboMessage(3)).toBe('3연속 정답!');
    expect(comboMessage(12)).toContain('12연속');
  });
  it('효과음은 콤보가 길수록 높아지고 7반음에서 멈춘다', () => {
    expect(comboTones(3)[0]).toBe(523.25);
    expect(comboTones(4)[0]).toBeGreaterThan(comboTones(3)[0]);
    expect(comboTones(10)).toEqual(comboTones(30));
  });
});
