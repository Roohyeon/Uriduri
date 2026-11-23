// 주간 신문 규칙 — 순수 함수 (화면·네트워크 없음). 테스트: tests/news.test.ts
// 한 주 = 월요일 ~ 일요일. 영수증 하나 = 그날 칸의 글 하나.
import { addDays, type IsoDate } from './dates.ts';

const DAY = 86_400_000;
const ms = (iso: IsoDate) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
/** 0 = 월요일 … 6 = 일요일 */
const mondayIndex = (iso: IsoDate) => (new Date(ms(iso)).getUTCDay() + 6) % 7;

/** 그 날짜가 속한 주의 월요일 */
export const weekStart = (iso: IsoDate): IsoDate => addDays(iso, -mondayIndex(iso));

/** 그 주의 7일 (월 ~ 일) */
export const weekDays = (iso: IsoDate): IsoDate[] => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));

/**
 * "N월 N주차" — 그 주의 목요일이 속한 달 기준 (한 주가 두 달에 걸치면 날이 더 많은 쪽 달).
 * 예: 2026-11-23(월)이 있는 주의 목요일은 11-26 → 11월 4주차
 */
export function weekOfMonth(iso: IsoDate): { month: number; week: number } {
  const thu = addDays(weekStart(iso), 3);
  const [, m, d] = thu.split('-').map(Number);
  return { month: m, week: Math.ceil(d / 7) };
}

/**
 * "제 N호" — 사귄 날이 있는 주를 제1호로, 한 주에 한 호씩 센다.
 * 사귄 날이 이번 주보다 뒤면(날짜를 미래로 고른 경우) 1호
 */
export function issueNo(anniversary: IsoDate, today: IsoDate): number {
  const weeks = Math.round((ms(weekStart(today)) - ms(weekStart(anniversary))) / (7 * DAY));
  return Math.max(1, weeks + 1);
}

export type NewsItem = { id: string; date: IsoDate; createdAt: number };

/**
 * 1면 고르기: 이번 주에서 영수증(사진)이 가장 많은 날 → 개수가 같으면 더 최근 날짜.
 * 그날 글이 여럿이면 가장 늦게 쓴 것을 1면 기사로. 이번 주 글이 없으면 undefined
 */
export function pickFront<T extends NewsItem>(weekItems: T[]): { date: IsoDate; item: T } | undefined {
  if (!weekItems.length) return undefined;
  const byDay = new Map<IsoDate, T[]>();
  for (const it of weekItems) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  const [date, items] = [...byDay.entries()].sort(([da, a], [db, b]) => b.length - a.length || (da < db ? 1 : -1))[0];
  const item = [...items].sort((a, b) => b.createdAt - a.createdAt)[0];
  return { date, item };
}

/** 이번 주에 해당하는 것만 (월 ~ 일) */
export function inWeek<T extends { date: IsoDate }>(items: T[], today: IsoDate): T[] {
  const days = new Set(weekDays(today));
  return items.filter((x) => days.has(x.date));
}

/** 단신: 1면을 뺀 이번 주 글, 최근 날짜 → 늦게 쓴 순으로 최대 n개 */
export function pickBriefs<T extends NewsItem>(weekItems: T[], frontId: string | undefined, n = 3): T[] {
  return weekItems
    .filter((x) => x.id !== frontId)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, n);
}
