// 스티커 다이어리의 쪽 (기획서 6-7) — 쪽은 날짜에 묶이지 않는다. 한 쪽 = 종이 한 장, 바탕은 고를 수 있다.
// 쪽 목록은 이 기기에 저장한다(데이터는 완성 직전에 서버로). 쪽 위 꾸미기는 DecorBoard가 'page.<id>' 판으로 저장한다.
export type PageBg = 'plain' | 'lined' | 'grid' | 'dot' | 'kraft';
export const PAGE_BGS: { id: PageBg; name: string }[] = [
  { id: 'plain', name: '무지' },
  { id: 'lined', name: '줄' },
  { id: 'grid', name: '모눈' },
  { id: 'dot', name: '점' },
  { id: 'kraft', name: '크라프트지' },
];
export type NotebookPage = { id: string; createdAt: number; bg: PageBg };
type Store = { pages: NotebookPage[]; last?: string };

const key = (roomId: string) => `uriduri.notebook.v1.${roomId}`;
const newPage = (): NotebookPage => ({ id: `pg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, createdAt: Date.now(), bg: 'plain' });

export function loadNotebook(roomId: string): Store {
  try {
    const v = JSON.parse(localStorage.getItem(key(roomId)) ?? 'null') as Store | null;
    if (v && Array.isArray(v.pages) && v.pages.length) return v;
  } catch { /* 처음 */ }
  return { pages: [newPage()] };
}
export function saveNotebook(roomId: string, s: Store) {
  try { localStorage.setItem(key(roomId), JSON.stringify(s)); } catch { /* 이번만 유지 */ }
}
export { newPage };

/** 쪽을 지울 때 그 쪽의 꾸미기도 지운다 (DecorBoard 저장 이름과 맞춘다) */
export function clearPageDecor(roomId: string, pageId: string) {
  const scope = `${roomId}.page.${pageId}`;
  for (const k of [`uriduri.diary.decor.v2.${scope}`, `uriduri.diary.order.v1.${scope}`, `uriduri.diary.hidden.v1.${scope}`, `uriduri.diary.pieces.v1.${scope}`]) {
    try { localStorage.removeItem(k); } catch { /* 무시 */ }
  }
}
/** 그 쪽에 붙인 것이 있는지 (빈 쪽은 저장·공유를 흐리게) */
export function pageHasPieces(roomId: string, pageId: string): boolean {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(`uriduri.diary.pieces.v1.${roomId}.page.${pageId}`) ?? '[]');
    return Array.isArray(v) && v.length > 0;
  } catch {
    return false;
  }
}
