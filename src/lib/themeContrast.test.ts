/**
 * 라이트·다크 모드의 글자/바탕 대비 검사 (WCAG 2.1 AA: 본문 4.5:1, 테두리 등 UI 요소 3:1).
 * 라이트 값은 Tailwind 기본 팔레트, 다크 값은 src/index.css의 .dark 블록에서 읽는다.
 */
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (relative: string) => readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8');
const themeCss = read('../../node_modules/tailwindcss/theme.css');
const appCss = read('../index.css');

type Oklch = [number, number, number];
const COLOR_RE = /--color-([a-z]+(?:-\d+)?):\s*(oklch\([^)]*\)|#[0-9a-f]{3,6})/g;

function parsePalette(css: string): Map<string, string> {
  return new Map([...css.matchAll(COLOR_RE)].map((m) => [m[1], m[2]]));
}

const light = parsePalette(themeCss);
const darkBlock = /\.dark\s*\{([^}]*)\}/.exec(appCss)?.[1] ?? '';
const dark = new Map([...light, ...parsePalette(darkBlock)]);

function toOklch(value: string): Oklch {
  if (value.startsWith('#')) {
    if (/^#f{3}(f{3})?$/i.test(value)) return [1, 0, 0];
    throw new Error(`지원하지 않는 색: ${value}`);
  }
  const [l, c, h] = value.slice(6, -1).trim().split(/\s+/);
  return [parseFloat(l) / 100, parseFloat(c), parseFloat(h)];
}

/** OKLCH → 상대 휘도 (sRGB 범위로 자른 뒤 계산) */
function luminance([L, C, H]: Oklch): number {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(Math.max(x, 0), 1);
  const r = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

function contrast(palette: Map<string, string>, fg: string, bg: string): number {
  const get = (name: string) => {
    const v = palette.get(name);
    if (!v) throw new Error(`팔레트에 없는 색: ${name}`);
    return luminance(toOklch(v));
  };
  const [hi, lo] = [get(fg), get(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [글자(또는 테두리), 바탕, 최소 대비, 쓰이는 곳] */
const PAIRS: [string, string, number, string][] = [
  // 정답·오답 (퀴즈 보기·피드백·결과 화면)
  ['emerald-900', 'emerald-50', 4.5, '정답 보기 글자'],
  ['emerald-800', 'emerald-50', 4.5, '정답 피드백 제목'],
  ['emerald-700', 'emerald-50', 4.5, '✓ 정답 표시'],
  ['rose-900', 'rose-50', 4.5, '오답 보기 글자'],
  ['rose-800', 'rose-50', 4.5, '오답 피드백 제목'],
  ['rose-700', 'rose-50', 4.5, '✗ 내 선택 표시'],
  ['slate-800', 'emerald-50', 4.5, '정답 피드백 해설'],
  ['slate-800', 'rose-50', 4.5, '오답 피드백 해설'],
  ['emerald-600', 'emerald-50', 3, '정답 보기 테두리'],
  ['rose-600', 'rose-50', 3, '오답 보기 테두리'],
  ['emerald-600', 'slate-50', 3, '정답 테두리 대 페이지'],
  ['rose-600', 'slate-50', 3, '오답 테두리 대 페이지'],
  // 일반 글자
  ['slate-900', 'slate-50', 4.5, '본문'],
  ['slate-900', 'white', 4.5, '카드 본문'],
  ['slate-500', 'white', 4.5, '보조 글자(카드)'],
  ['slate-500', 'slate-50', 4.5, '보조 글자(페이지)'],
  ['slate-600', 'white', 4.5, '설명 글자'],
  ['slate-700', 'slate-200', 4.5, '단원 배지'],
  ['white', 'indigo-600', 4.5, '주 버튼'],
  ['white', 'rose-600', 4.5, '나가기 확인 버튼'],
  ['indigo-700', 'indigo-50', 4.5, '문제 수 배지'],
  ['indigo-700', 'indigo-100', 4.5, '카테고리 배지'],
  ['indigo-900', 'indigo-50', 4.5, '랭킹 내 행'],
  ['amber-900', 'amber-100', 4.5, '콤보 배지'],
  ['amber-800', 'amber-100', 4.5, '법령 기준 배지'],
  ['amber-700', 'slate-50', 4.5, '연속 정답 글자'],
  ['rose-600', 'white', 4.5, '오류 메시지'],
  ['emerald-700', 'white', 4.5, '검수 완료 표시'],
];

describe.each([
  ['라이트', light],
  ['다크', dark],
] as const)('%s 모드 대비', (_mode, palette) => {
  it.each(PAIRS)('%s / %s ≥ %s:1 (%s)', (fg, bg, min) => {
    expect(contrast(palette, fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

it('다크 블록이 실제로 색을 바꾼다', () => {
  expect(dark.get('white')).not.toBe(light.get('white'));
  expect(dark.get('emerald-50')).toBe(light.get('emerald-950'));
});
