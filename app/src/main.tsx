import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
// 종이 신문 리뉴얼 글꼴 (2026-11-23) — 셋 다 SIL OFL 1.1: 상업적 사용·앱 포함 가능, 글꼴 파일 단독 판매만 금지
// v7 화면이 쓰는 굵기만 부른다 (2026-12-16 처음 로딩 빠르게). 예전 v6 화면을 다시 쓰면 그 글꼴도 여기서 다시 부른다:
// noto-serif-kr 400·600, playfair-display 500, gaegu, gowun-dodum, nanum-pen-script, ibm-plex-mono 400·600
import '@fontsource/noto-serif-kr/700.css';
import '@fontsource/playfair-display/700.css';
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
