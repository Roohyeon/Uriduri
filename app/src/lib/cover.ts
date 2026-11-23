// 홈 대표 사진 (2026-11-23) — 고르는 규칙은 순수 함수, 저장은 기기 안 localStorage. 테스트: tests/cover.test.ts
//
// ⚠ 한계: 대표로 고른 기록은 이 기기(브라우저)에만 저장된다 → 상대 화면에는 안 보이고, 상대는 자기 대표를 따로 고른다.
//   둘이 같이 보려면 방 정보(RoomInfo)에 coverReceiptId 칸과 그 값을 바꾸는 setCover() 함수가 필요하다 (데이터·API 변경 = 다음 작업).
import type { IsoDate } from './dates.ts';

type Item = { id: string; date: IsoDate; createdAt: number };

/** 최신순: 날짜가 최근인 것 → 같은 날이면 늦게 쓴 것 */
export function newestFirst<T extends Item>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
}

/**
 * 대표 기록: 고른 기록이 아직 있으면 그것, 없으면(안 골랐거나 지워짐) 가장 최근 기록.
 * 기록이 하나도 없으면 undefined
 */
export function resolveCover<T extends Item>(items: T[], savedId: string | null | undefined): T | undefined {
  return items.find((x) => x.id === savedId) ?? newestFirst(items)[0];
}

/** "Tue, Nov 24" — 'YYYY-MM-DD'를 그 날짜 그대로 (시간대 때문에 하루 밀리지 않게 UTC로) */
const enFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
export const enDate = (iso: IsoDate): string => enFmt.format(new Date(`${iso}T00:00:00Z`));

const key = (roomId: string, userId: string) => `uriduri.cover.${roomId}.${userId}`;

/** 기기 안에 저장된 대표 기록 id (방·사람별) */
export const coverStore = {
  get: (roomId: string, userId: string): string | null => {
    try { return localStorage.getItem(key(roomId, userId)); } catch { return null; }
  },
  set: (roomId: string, userId: string, receiptId: string) => {
    try { localStorage.setItem(key(roomId, userId), receiptId); } catch { /* 못 남기면 가장 최근 기록이 대표로 보일 뿐 */ }
  },
};
