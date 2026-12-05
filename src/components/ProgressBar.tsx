interface Props {
  value: number;
  max: number;
  label: string;
  /** Tailwind 배경색 클래스 */
  colorClass?: string;
}

export function ProgressBar({ value, max, label, colorClass = 'bg-indigo-600' }: Props) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <div className={`h-full rounded-full transition-[width] duration-300 ${colorClass}`} style={{ width: `${percent}%` }} />
    </div>
  );
}
