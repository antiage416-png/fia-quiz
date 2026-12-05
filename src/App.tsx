import { useEffect, useRef } from 'react';
import { questionBank } from './data/questionBank';
import { CategoryScreen } from './screens/CategoryScreen';
import { QuizScreen } from './screens/QuizScreen';
import { RankingScreen } from './screens/RankingScreen';
import { ResultScreen } from './screens/ResultScreen';
import { StartScreen } from './screens/StartScreen';
import { GameProvider, useGame } from './state/GameContext';

function CurrentScreen() {
  const { state } = useGame();
  useFocusHeadingOnScreenChange(state.screen);
  switch (state.screen) {
    case 'start':
      return <StartScreen />;
    case 'category':
      return <CategoryScreen />;
    case 'quiz':
      return <QuizScreen />;
    case 'result':
      return <ResultScreen />;
    case 'ranking':
      return <RankingScreen />;
  }
}

/**
 * 화면이 바뀌면 새 화면의 제목(h1)으로 포커스를 옮긴다. 키보드 사용자는 이어서 Tab으로 이동하고,
 * 화면 읽기 프로그램은 새 화면 제목을 읽는다. 퀴즈 화면은 문제·버튼 포커스를 스스로 관리한다.
 * 첫 화면(앱 시작)에서는 옮기지 않는다.
 */
function useFocusHeadingOnScreenChange(screen: string) {
  const previous = useRef(screen);
  useEffect(() => {
    if (previous.current === screen) return;
    previous.current = screen;
    if (screen === 'quiz') return;
    const heading = document.querySelector<HTMLElement>('main h1');
    if (!heading) return;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    heading.classList.add('outline-none');
    heading.focus();
  }, [screen]);
}

export default function App() {
  return (
    <GameProvider>
      {import.meta.env.DEV && questionBank.issues.length > 0 && (
        <div role="alert" className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-900">
          문제 데이터 오류 {questionBank.issues.length}건 — 콘솔을 확인하세요.
        </div>
      )}
      <CurrentScreen />
    </GameProvider>
  );
}
