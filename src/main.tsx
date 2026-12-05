import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { SettingsProvider } from './state/SettingsContext';
import './index.css';

// 문제 검수 화면은 개발 서버에서만 연다. import.meta.env.DEV가 false인 프로덕션 빌드에서는
// 이 분기가 통째로 제거되어 ReviewScreen 코드가 번들에 들어가지 않는다.
const isReviewRoute = import.meta.env.DEV && window.location.pathname.replace(/\/+$/, '') === '/review';
const ReviewScreen = import.meta.env.DEV
  ? lazy(() => import('./screens/ReviewScreen').then((m) => ({ default: m.ReviewScreen })))
  : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      {isReviewRoute && ReviewScreen ? (
        <Suspense fallback={null}>
          <ReviewScreen />
        </Suspense>
      ) : (
        <App />
      )}
    </SettingsProvider>
  </StrictMode>,
);
