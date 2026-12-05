import { useId } from 'react';
import { THEME_LABELS, type ThemePreference } from '../lib/settings';
import { useSettings } from '../state/SettingsContext';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];

/** 화면 테마와 콤보 효과 설정. 바꾸는 즉시 적용되고 이 기기에 저장된다. */
export function SettingsPanel() {
  const { settings, update, reducedMotion } = useSettings();
  const motionNoteId = useId();

  return (
    <details className="group rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-2xl px-5 py-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 [&::-webkit-details-marker]:hidden">
        <span>⚙ 설정</span>
        <span aria-hidden className="text-slate-500 transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="space-y-5 border-t border-slate-200 px-5 py-4">
        <fieldset>
          <legend className="text-sm font-semibold">화면 테마</legend>
          <div className="mt-2 inline-flex rounded-xl bg-slate-200 p-1">
            {THEMES.map((t) => (
              <label
                key={t}
                className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-indigo-600 ${
                  settings.theme === t ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <input
                  type="radio"
                  name="theme"
                  value={t}
                  checked={settings.theme === t}
                  onChange={() => update({ theme: t })}
                  className="sr-only"
                />
                {THEME_LABELS[t]}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">연속 정답(콤보) 효과</legend>
          <Toggle
            label="효과음"
            checked={settings.comboSound}
            onChange={(v) => update({ comboSound: v })}
          />
          <Toggle
            label="애니메이션"
            checked={settings.comboAnimation}
            onChange={(v) => update({ comboAnimation: v })}
            describedBy={reducedMotion ? motionNoteId : undefined}
          />
          {reducedMotion && (
            <p id={motionNoteId} className="text-xs text-slate-500">
              기기에서 '동작 줄이기'가 켜져 있어 애니메이션 없이 배지만 표시합니다.
            </p>
          )}
        </fieldset>
      </div>
    </details>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  describedBy,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  describedBy?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 transition-colors peer-checked:bg-indigo-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600 after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
      />
    </label>
  );
}
