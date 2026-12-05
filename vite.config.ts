/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * 프로덕션 빌드에서는 검수 완료(reviewed: true) 문제만 번들에 넣는다.
 * 검수 전 초안은 출제되지 않으므로 배포본에 실을 필요가 없고, 번들도 그만큼 작아진다.
 * 개발 서버·테스트에서는 전체 문제를 그대로 읽는다 (/review 화면이 검수 전 문제를 보여 줘야 하므로).
 */
function reviewedQuestionsOnly(): Plugin {
  return {
    name: 'reviewed-questions-only',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\/]src[\/]data[\/]questions[\/][^\/]+\.json$/.test(id)) return null;
      const data: unknown = JSON.parse(code);
      if (!Array.isArray(data)) return null;
      const reviewed = data.filter((q) => (q as { reviewed?: unknown })?.reviewed === true);
      return { code: JSON.stringify(reviewed), map: null };
    },
  };
}

export default defineConfig({
  plugins: [reviewedQuestionsOnly(), react(), tailwindcss()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
