import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/600.css';
import '@fontsource/nanum-pen-script/400.css';
// 종이 신문 리뉴얼 글꼴 (2026-11-23) — 셋 다 SIL OFL 1.1: 상업적 사용·앱 포함 가능, 글꼴 파일 단독 판매만 금지
import '@fontsource/noto-serif-kr/400.css';
import '@fontsource/noto-serif-kr/600.css';
import '@fontsource/noto-serif-kr/700.css';
import '@fontsource/gaegu/400.css';
import '@fontsource/playfair-display/500.css'; // 일기면 'Dear Diary' (2026-12-09)
import '@fontsource/playfair-display/700.css';
import '@fontsource/gowun-dodum/400.css'; // 기사 글 내용 (2026-12-09)
import './index.css';
import App from './App';
import { resetAllLocal } from './services/local';

/** 개발용: 주소에 ?reset=all을 붙이면 이 브라우저의 우리두리 데이터를 전부 지우고 시작한다 (로컬 모드 전용) */
async function devReset() {
  const url = new URL(window.location.href);
  if (url.searchParams.get('reset') !== 'all') return;
  await resetAllLocal();
  url.searchParams.delete('reset');
  window.history.replaceState(null, '', url);
}

// 알림 일꾼 (prd 6-3-1). 못 부르는 브라우저는 알림만 없다
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

void devReset().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
