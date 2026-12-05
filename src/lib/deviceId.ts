import { randomUUID } from './uuid';

export const DEVICE_ID_KEY = 'fia-quiz:device-id';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 처음 접속할 때 UUID를 만들어 저장하고, 이후에는 같은 값을 돌려준다. */
export function getOrCreateDeviceId(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  newId: () => string = randomUUID,
): string {
  try {
    const existing = storage?.getItem(DEVICE_ID_KEY);
    if (existing && UUID_PATTERN.test(existing)) return existing;
    const id = newId();
    storage?.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    // localStorage 접근이 막힌 환경: 이번 세션에서만 쓰는 id
    return newId();
  }
}
