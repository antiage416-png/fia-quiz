import { comboMessage } from '../lib/combo';

/**
 * 콤보 표시. animate가 false면(설정 끔 또는 시스템 '동작 줄이기') 움직임 없이 배지만 보여 준다.
 * 화면 읽기 프로그램에는 피드백 영역이 이미 정답을 알리므로 장식으로 처리한다.
 */
export function ComboBurst({ streak, animate }: { streak: number; animate: boolean }) {
  const message = comboMessage(streak);
  if (!message) return null;
  return (
    <span
      aria-hidden
      className={`inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-sm font-extrabold text-amber-900 ring-1 ring-amber-300 ${
        animate ? 'combo-pop' : ''
      }`}
    >
      <span className={animate ? 'combo-flame' : ''}>🔥</span>
      {message}
    </span>
  );
}
