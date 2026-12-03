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
import '@fontsource/playfair-display/700.css';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
