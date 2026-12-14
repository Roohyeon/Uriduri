// 홈 1면 규칙 — 순수 함수 (화면·저장소 없음). 테스트: tests/home.test.ts
// 기준: prd v7 6-1, dev/uriduri/prompts/01-홈.md 2장
import { todayIso, type IsoDate } from './dates.ts';
import { mondayOf } from './diary.ts';

type E = { id: string; date: IsoDate; createdAt: number };
type WeekLike<T extends E> = {
  entries: T[];
  hearts: { entryId: string }[];
  replies: { entryId: string }[];
  front: { week: IsoDate; entryId: string } | null;
};

/** 이번 주 월요일 (기기 시간대 기준) */
export function homeWeek(now: Date = new Date()): IsoDate {
  return mondayOf(todayIso(now));
}

/** 이번 주 다른 기사는 2개까지 */
export const OTHER_MAX = 2;

export type HomeArticle<T> = { entry: T; hearts: number; replies: number };
export type HomePage<T> = { front: T | null; others: HomeArticle<T>[] };

/**
 * 그 주 데이터로 홈을 만든다.
 * - 1면: 그 주(monday)의 1면 기록. 기록이 지워졌거나 다른 주 것이면 없음
 * - 다른 기사: 그 주 기록 중 1면이 아닌 것, 최근에 올린 순으로 2개까지 (2026-12-14 사용자 결정). 두 사람 기록을 섞는다
 */
export function homePage<T extends E>(week: WeekLike<T>, monday: IsoDate): HomePage<T> {
  const mine = week.entries.filter((e) => mondayOf(e.date) === monday);
  const frontId = week.front?.week === monday ? week.front.entryId : null;
  const front = (frontId && mine.find((e) => e.id === frontId)) || null;
  const others = mine
    .filter((e) => e !== front)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, OTHER_MAX)
    .map((entry) => ({
      entry,
      hearts: week.hearts.filter((h) => h.entryId === entry.id).length,
      replies: week.replies.filter((r) => r.entryId === entry.id).length,
    }));
  return { front, others };
}
