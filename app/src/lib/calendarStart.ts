// 달력 한 주의 시작 요일 (2026-12-14 사용자 요청: 설정에서 일요일·월요일 고르기).
// 이 기기에만 남긴다(상대 휴대폰은 따로). 기본은 지금까지처럼 월요일.
// 캘린더 달력에만 쓴다. Dear Diary 한 주 줄과 1면(한 주에 하나)은 월요일 기준 그대로.
export type CalendarStart = 'mon' | 'sun';
const KEY = 'uriduri.calendarStart';
export const CALENDAR_START_NAMES: Record<CalendarStart, string> = { sun: '일요일', mon: '월요일' };

export function getCalendarStart(): CalendarStart {
  try {
    return localStorage.getItem(KEY) === 'sun' ? 'sun' : 'mon';
  } catch {
    return 'mon';
  }
}
export function setCalendarStart(v: CalendarStart): void {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* 못 남기면 월요일로 보일 뿐 */
  }
}

const HEADS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
/** 달력 머리 요일 */
export const weekHeads = (start: CalendarStart) => (start === 'sun' ? ['SUN', ...HEADS.slice(0, 6)] : [...HEADS]);
