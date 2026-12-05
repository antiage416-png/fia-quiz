import { comboTones } from '../lib/combo';

let ctx: AudioContext | null = null;

/**
 * 콤보 효과음. 오디오 파일 없이 Web Audio로 짧은 상승음 3개를 낸다.
 * 정답 클릭·키 입력(사용자 동작) 직후에 불리므로 자동재생 제한에 걸리지 않는다.
 */
export function playComboSound(streak: number): void {
  try {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    ctx ??= new AudioCtor();
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime + 0.01;
    comboTones(streak).forEach((freq, i) => {
      const t = start + i * 0.07;
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  } catch {
    // 효과음은 부가 기능이라 실패해도 게임을 막지 않는다.
  }
}
