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

/**
 * 이번 주 1면 (기획서 6-4, 2026-12-03)
 * 1. 두 사람이 모두 "대표화면으로 지정하기"를 누른 기사 글. 여러 편이면 가장 나중에 둘 다 누른 것
 * 2. 없으면 가장 최근 기사 글
 * 반응(도장·답글)은 1면을 정하지 않는다. weekItems는 이번 주 기사 글만 넘긴다
 */
export function pickFrontPage<T extends Item & { picks: { userId: string; at: number }[] }>(
  weekItems: T[],
  memberIds: string[],
): { item: T; chosen: boolean } | undefined {
  const both = (x: T) => memberIds.length === 2 && memberIds.every((id) => x.picks.some((p) => p.userId === id));
  /** 둘 다 누른 시각 = 나중에 누른 사람의 시각 */
  const doneAt = (x: T) => Math.max(...x.picks.filter((p) => memberIds.includes(p.userId)).map((p) => p.at));
  const chosen = weekItems.filter(both).sort((a, b) => doneAt(b) - doneAt(a))[0];
  if (chosen) return { item: chosen, chosen: true };
  const latest = newestFirst(weekItems)[0];
  return latest ? { item: latest, chosen: false } : undefined;
}

/** 대표화면으로 지정하기 단추 상태 (기획서 6-4 표) */
export type PickState = 'none' | 'mine' | 'theirs' | 'both';
export function pickState(picks: { userId: string }[], me: string, partner: string | undefined): PickState {
  const m = picks.some((p) => p.userId === me);
  const t = !!partner && picks.some((p) => p.userId === partner);
  return m && t ? 'both' : m ? 'mine' : t ? 'theirs' : 'none';
}

/**
 * 홈 알림 띠 (2026-12-09 사용자 요청): 상대가 대표로 골랐는데 나는 아직 안 고른 이번 주 기사 글 중
 * 상대가 가장 나중에 고른 것. 이미 본 것(seenAt 이전)은 다시 알리지 않는다. weekItems는 이번 주 기사 글만 넘긴다
 */
export function partnerPickNotice<T extends Item & { picks: { userId: string; at: number }[] }>(
  weekItems: T[],
  me: string,
  partner: string | undefined,
  seenAt: number,
): { item: T; at: number } | undefined {
  if (!partner) return undefined;
  let best: { item: T; at: number } | undefined;
  for (const x of weekItems) {
    if (x.picks.some((p) => p.userId === me)) continue;
    const p = x.picks.find((q) => q.userId === partner);
    if (p && p.at > seenAt && (!best || p.at > best.at)) best = { item: x, at: p.at };
  }
  return best;
}

const seenKey = (roomId: string, userId: string) => `uriduri.pickNotice.${roomId}.${userId}`;
/** 알림 띠를 어디까지 봤는지 (상대가 고른 시각). 기기 안에만 남긴다 */
export const pickNoticeSeen = {
  get: (roomId: string, userId: string): number => {
    try { return Number(localStorage.getItem(seenKey(roomId, userId))) || 0; } catch { return 0; }
  },
  set: (roomId: string, userId: string, at: number) => {
    try { localStorage.setItem(seenKey(roomId, userId), String(at)); } catch { /* 못 남기면 다음에 한 번 더 보일 뿐 */ }
  },
};
