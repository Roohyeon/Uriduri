// 이 기기에만 남기는 설정 (2026-12-03) — 밀어서 열 화면, 홈에 더한 블록
// 기본값은 기획서대로: 밀어서 열 화면 = 캘린더, 홈 블록 = 없음

/** 홈에서 왼쪽으로 밀면 나오는 화면 (기획서 6-4) */
export type SwipeTarget = 'calendar' | 'today' | 'likes' | 'notebook';
export const SWIPE_TARGETS: { id: SwipeTarget; name: string }[] = [
  { id: 'calendar', name: '캘린더' },
  { id: 'today', name: '오늘 일기면' },
  { id: 'likes', name: '찜 목록' },
  { id: 'notebook', name: '다이어리' },
];
const SWIPE_KEY = 'uriduri:swipeTarget';
export function getSwipeTarget(): SwipeTarget {
  try {
    const v = localStorage.getItem(SWIPE_KEY);
    return SWIPE_TARGETS.some((t) => t.id === v) ? (v as SwipeTarget) : 'calendar';
  } catch {
    return 'calendar';
  }
}
export function setSwipeTarget(v: SwipeTarget) {
  try { localStorage.setItem(SWIPE_KEY, v); } catch { /* 못 남기면 기본값(캘린더) */ }
}

/** 홈에 더할 수 있는 블록 (기획서 6-4 ④). 처음 홈에는 아무것도 없고, 할 일·버킷리스트도 여기서 더한다 (2026-12-10 사용자 요청) */
export type HomeBlock = 'schedule' | 'todo' | 'bucket' | 'notebook';
export const HOME_BLOCKS: { id: HomeBlock; name: string; note?: string }[] = [
  { id: 'schedule', name: '편성표', note: '한 주 7일을 하루 한 줄로' },
  { id: 'todo', name: '우리의 할 일' },
  { id: 'bucket', name: '버킷리스트' },
  // 스티커 다이어리 들어가는 줄 — 캘린더의 공책 아이콘을 여기로 옮겼다 (2026-12-10 사용자 요청)
  { id: 'notebook', name: '스티커 다이어리', note: '사진과 스티커로 꾸미는 공책' },
];
const BLOCKS_KEY = 'uriduri:homeBlocks';
export function getHomeBlocks(): HomeBlock[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(BLOCKS_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is HomeBlock => HOME_BLOCKS.some((b) => b.id === x)) : [];
  } catch {
    return [];
  }
}
export function setHomeBlocks(v: HomeBlock[]) {
  try { localStorage.setItem(BLOCKS_KEY, JSON.stringify(v)); } catch { /* 이번만 유지 */ }
}
