import { describe, expect, it } from 'vitest';
import { DEVICE_ID_KEY, getOrCreateDeviceId } from './deviceId';
import { randomUUID } from './uuid';

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('getOrCreateDeviceId', () => {
  it('처음에는 UUID를 만들어 저장하고, 다음부터는 같은 값을 쓴다', () => {
    const storage = fakeStorage();
    const first = getOrCreateDeviceId(storage);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(storage.data.get(DEVICE_ID_KEY)).toBe(first);
    expect(getOrCreateDeviceId(storage)).toBe(first);
  });

  it('저장된 값이 UUID가 아니면 새로 만든다', () => {
    const storage = fakeStorage({ [DEVICE_ID_KEY]: 'garbage' });
    expect(getOrCreateDeviceId(storage, () => 'new-id')).toBe('new-id');
  });

  it('localStorage 접근이 막혀도 id를 돌려준다', () => {
    const broken = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
    };
    expect(getOrCreateDeviceId(broken, () => 'temp-id')).toBe('temp-id');
  });
});

describe('randomUUID', () => {
  it('UUID v4 형식', () => {
    expect(randomUUID()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
