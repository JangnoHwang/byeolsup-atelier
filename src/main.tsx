import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import './index.css';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

// PWA 서비스 워커 등록 (Capacitor 네이티브 앱에서는 생략 — 앱 안의 파일을 그대로 써야 하므로)
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !Capacitor.isNativePlatform()
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 로컬 환경 미지원 시 조용히 무시
    });
  });
} else if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // 예전 버전이 네이티브 앱 안에 남긴 서비스 워커가 있으면 정리
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => regs.forEach((r) => void r.unregister()))
    .catch(() => {});
}
