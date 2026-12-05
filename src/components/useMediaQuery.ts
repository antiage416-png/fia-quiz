import { useSyncExternalStore } from 'react';

/** CSS 미디어 쿼리 일치 여부. 시스템 설정이 바뀌면 다시 그린다. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
