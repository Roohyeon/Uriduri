import { WEEKDAY_KO, type Weekday } from './types';

/** 요일 라벨: ink 1px 테두리 알약, 소문자 영문 요일 11px. 화면 읽기에서는 한국어 요일 */
export function DayLabel({ day }: { day: Weekday }) {
  return (
    <span className="day-label">
      <span aria-hidden="true">{day}</span>
      <span className="sr-only">{WEEKDAY_KO[day]}</span>
    </span>
  );
}
