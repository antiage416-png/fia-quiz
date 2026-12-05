import { toSaveError, type RecordStore } from '../lib/recordStore';
import type { GameRecord } from '../lib/types';
import type { GameAction } from './gameReducer';

/** 기록 저장 흐름: SAVE_START → 성공 SAVE_SUCCESS / 실패 SAVE_FAILURE. 예외를 밖으로 던지지 않는다. */
export async function saveRecord(store: RecordStore, record: GameRecord, dispatch: (action: GameAction) => void): Promise<void> {
  dispatch({ type: 'SAVE_START', record });
  try {
    await store.save(record);
    dispatch({ type: 'SAVE_SUCCESS', record });
  } catch (err) {
    const error = toSaveError(err);
    console.error('[기록 저장 실패]', error.reason, error.message);
    dispatch({ type: 'SAVE_FAILURE', record, reason: error.reason });
  }
}
