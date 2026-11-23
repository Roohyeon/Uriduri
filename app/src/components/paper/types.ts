// 종이 신문 공통 컴포넌트에서 함께 쓰는 값 모양 — 순수 함수만
import type { IsoDate } from '../../lib/dates';

/** 요일 라벨에 쓰는 소문자 영문 요일 */
export type Weekday = 'SUN' | 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT';
export const WEEKDAYS: readonly Weekday[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
/** 화면 읽기용 한국어 요일 */
export const WEEKDAY_KO: Record<Weekday, string> = { SUN: '일요일', MON: '월요일', TUE: '화요일', WED: '수요일', THU: '목요일', FRI: '금요일', SAT: '토요일' };

/** 'YYYY-MM-DD' → 요일 (기기 시간대와 상관없이 날짜 값 그대로) */
export function weekdayOf(iso: IsoDate): Weekday {
  const [y, m, d] = iso.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export const isWeekend = (day: Weekday) => day === 'SAT' || day === 'SUN';

/**
 * 오늘 칸에 붙이는 장식 프리셋 — 사용자가 끌어 옮기지 않고 칸의 정해진 자리에 붙는다.
 * 저장: 이번 작업에서는 기기 안(localStorage)에만 → 상대 기기에는 안 보인다.
 *       데이터·API에 장식 필드를 추가하는 작업(B)에서 공유되게 바꾼다.
 */
export type DecorPreset = 'tape' | 'polaroid' | 'heart' | 'check';
export const DECOR_PRESETS: readonly { id: DecorPreset; name: string }[] = [
  { id: 'tape', name: '마스킹테이프' },
  { id: 'polaroid', name: '폴라로이드' },
  { id: 'heart', name: '하트 라벨' },
  { id: 'check', name: '체크 띠' },
];

/** 쓴 사람: 나 = ink, 상대 = partner 색 손글씨 */
export type Author = 'me' | 'partner';

/**
 * 요일 칸에 들어가는 글 하나.
 * 지금은 영수증 1장 = 글 1개(사진 필수, 50자 이하)지만, 사진 없는 글·긴 일기가 들어와도 그대로 보이게 만든다 (작업 B 대비).
 */
export type DayEntry = {
  id: string;
  text: string;
  author: Author;
  /** 화면 읽기용 이름 — 글자색만으로 구분하지 않게 [03-1.4.1] */
  authorName: string;
  /** 없으면 사진 없는 글. src가 없으면 사진 자리(pink)만 */
  photo?: { src?: string; alt: string };
};
