import { getOrCreateDeviceId } from './deviceId';
import { createLocalRecordStore, type RecordStore } from './recordStore';
import { SupabaseRecordStore, type RpcClient } from './supabaseRecordStore';

const REQUEST_TIMEOUT_MS = 10_000;

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * supabase-js는 첫 화면에 필요 없으므로 첫 rpc 호출 때 따로 불러온다 (초기 번들에서 분리).
 * 불러오기에 실패하면 다음 호출 때 다시 시도한다.
 */
function createRpcClient(url: string, anonKey: string): RpcClient {
  let client: Promise<import('@supabase/supabase-js').SupabaseClient> | null = null;
  const getClient = () =>
    (client ??= import('@supabase/supabase-js').then(
      // 로그인 기능이 없으므로 세션 저장·갱신을 끈다.
      ({ createClient }) => createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } }),
      (err: unknown) => {
        client = null;
        throw err;
      },
    ));
  return {
    rpc: async (fn, args) => {
      const supabase = await getClient();
      return supabase.rpc(fn, args).abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT_MS));
    },
  };
}

/**
 * 앱 전체에서 쓰는 저장소. 환경변수(.env.local의 VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)가
 * 있으면 Supabase, 없으면 localStorage를 쓴다.
 */
function createRecordStore(): RecordStore {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    console.info('[기록 저장소] Supabase 환경변수가 없어 이 기기(localStorage)에만 저장합니다.');
    return createLocalRecordStore();
  }
  return new SupabaseRecordStore(createRpcClient(url, anonKey), getOrCreateDeviceId(safeLocalStorage()));
}

export const recordStore: RecordStore = createRecordStore();
