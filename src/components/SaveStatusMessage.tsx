import { useGame } from '../state/GameContext';

/** 결과 화면·랭킹 화면 공용 저장 상태 표시. 실패해도 화면은 그대로 두고 재시도만 제공한다. */
export function SaveStatusMessage() {
  const { state, actions, store } = useGame();
  if (!state.record) return null;

  const retryButton = (
    <button
      type="button"
      onClick={actions.retrySave}
      className="ml-1 rounded-md bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
    >
      다시 시도
    </button>
  );

  return (
    <div role="status" className="mt-3 flex min-h-8 flex-wrap items-center justify-center gap-1 text-center text-xs">
      {(state.saveStatus === 'idle' || state.saveStatus === 'saving') && (
        <span className="text-slate-500">기록 저장 중…</span>
      )}
      {state.saveStatus === 'saved' && (
        <span className="text-emerald-700">
          ✓ {store.kind === 'remote' ? '랭킹에 기록을 등록했어요' : '이 기기에 기록을 저장했어요 (오프라인 모드)'}
        </span>
      )}
      {state.saveStatus === 'failed' && state.saveError === 'invalid' && (
        <span className="text-rose-700">⚠ 기록이 유효하지 않아 저장할 수 없어요.</span>
      )}
      {state.saveStatus === 'failed' && state.saveError === 'rate_limited' && (
        <span className="text-rose-700">⚠ 너무 빨리 저장을 다시 시도했어요. 10초 뒤에 눌러 주세요.{retryButton}</span>
      )}
      {state.saveStatus === 'failed' && state.saveError === 'network' && (
        <span className="text-rose-700">⚠ 기록을 저장하지 못했어요. 네트워크를 확인해 주세요.{retryButton}</span>
      )}
    </div>
  );
}
