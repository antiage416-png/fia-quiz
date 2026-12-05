import { useEffect, useRef, useState } from 'react';
import { remainingSecFromElapsed } from '../lib/scoring';

/**
 * startedAt부터 durationSec 동안 남은 초를 돌려준다. running이 false면 멈춘다.
 * 남은 시간이 0이 되면 onExpire를 한 번 호출한다. 시각은 Date.now() 기준으로 계산해
 * 탭이 백그라운드여서 인터벌이 늦어져도 오차가 쌓이지 않는다.
 */
export function useCountdown(startedAt: number, running: boolean, onExpire: () => void): number {
  const [remaining, setRemaining] = useState(() => remainingSecFromElapsed(Date.now() - startedAt));
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  useEffect(() => {
    if (!running) return;
    let fired = false;
    const tick = () => {
      const left = remainingSecFromElapsed(Date.now() - startedAt);
      setRemaining(left);
      if (left <= 0 && !fired) {
        fired = true;
        onExpireRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [startedAt, running]);

  return remaining;
}
