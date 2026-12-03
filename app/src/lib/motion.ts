import { flushSync } from 'react-dom';

/** 움직임 줄이기 설정이면 부드러운 스크롤 대신 바로 이동 [04 List:111, Wheel:35] */
export const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

/*
 * 화면 넘김 모션 (2026-11-23) — 홈 ↔ 다이어리를 종이 넘기듯 옆으로 밀어 바꾼다
 * - View Transitions API: 지금 화면을 찍어 두고, 새 화면으로 바꾼 뒤 둘을 옆으로 민다 (index.css의 html[data-slide])
 * - 'next' = 오른쪽 장으로(지금 화면은 왼쪽으로 나감), 'prev' = 왼쪽 장으로
 * - 이 API가 없는 브라우저나 움직임 줄이기 설정이면 모션 없이 바로 바꾼다
 */

type VT = { finished: Promise<void> };
export function slideTo(dir: 'next' | 'prev', go: () => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
  if (!doc.startViewTransition || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { go(); return; }
  const html = document.documentElement;
  html.dataset.slide = dir;
  const t = doc.startViewTransition(() => flushSync(go));
  t.finished.finally(() => { if (html.dataset.slide === dir) delete html.dataset.slide; });
}
