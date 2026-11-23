// 한 주의 시작 요일 설정 (2026-11-23) — 기기 안 localStorage에만 저장 → 상대 기기에는 따로 정한다.
// 기본은 일요일. 주간 다이어리의 요일 순서와 신문의 "N월 N주차"·"제 N호"가 이 값을 따른다.
import type { WeekStartDay } from './news.ts';

const KEY = 'uriduri:weekStart';
export const WEEK_START_DEFAULT: WeekStartDay = 'sun';
export const WEEK_START_NAMES: Record<WeekStartDay, string> = { sun: '일요일', mon: '월요일' };

export function getWeekStart(): WeekStartDay {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'sun' || v === 'mon' ? v : WEEK_START_DEFAULT;
  } catch {
    return WEEK_START_DEFAULT;
  }
}

export function setWeekStart(v: WeekStartDay): void {
  try { localStorage.setItem(KEY, v); } catch { /* 못 남기면 기본값(일요일)으로 보일 뿐 */ }
}
