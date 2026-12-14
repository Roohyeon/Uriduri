// 설정 화면 규칙 — 순수 함수. 테스트: tests/settings.test.ts
import type { IsoDate } from './dates';

/** 년·월·일 휠 값 */
export type Ymd = [number, number, number];

/** 휠 년 기둥의 처음 해 (시안: 2015~올해). 저장된 사귄 날이 더 앞이면 그 해부터 */
export const WHEEL_MIN_YEAR = 2015;

/** 그 달의 마지막 날 (2월은 윤년에 29) */
export const daysInMonth = (y: number, m: number) => new Date(y, m, 0).getDate();

export const isoToYmd = (iso: IsoDate): Ymd => [+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10)];
export const ymdToIso = ([y, m, d]: Ymd): IsoDate => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/**
 * 휠 기둥마다 고를 수 있는 끝.
 * - 미래 날짜는 고를 수 없다: 올해면 월은 이번 달까지, 이번 달이면 일은 오늘까지
 * - 그 달에 없는 날(2월 31일)은 고를 수 없다: 일의 끝을 달에 맞춘다
 */
export function wheelBounds([y, m]: Ymd, today: IsoDate, minYear = WHEEL_MIN_YEAR) {
  const [ty, tm, td] = isoToYmd(today);
  const monthMax = y >= ty ? tm : 12;
  const dayMax = Math.min(daysInMonth(y, m), y >= ty && m >= tm ? td : 31);
  return { year: [Math.min(minYear, ty), ty] as const, month: [1, monthMax] as const, day: [1, dayMax] as const };
}

/** 휠 값을 고를 수 있는 범위 안으로 (년 → 월 → 일 순서로 맞춘다) */
export function clampYmd([y0, m0, d0]: Ymd, today: IsoDate, minYear = WHEEL_MIN_YEAR): Ymd {
  const fit = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
  const y = fit(y0, wheelBounds([y0, 1, 1], today, minYear).year);
  const m = fit(m0, wheelBounds([y, 1, 1], today, minYear).month);
  const d = fit(d0, wheelBounds([y, m, 1], today, minYear).day);
  return [y, m, d];
}

/** 설정 줄에 보이는 사귄 날: '2025. 10. 25' (시안) */
export const sinceText = (iso: IsoDate) => {
  const [y, m, d] = isoToYmd(iso);
  return `${y}. ${m}. ${d}`;
};

/** 방 지우기 확인 글자: `삭제`를 정확히 적어야 [지우기]가 켜진다 (앞뒤 빈칸만 봐준다) */
export const DELETE_WORD = '삭제';
export const deleteConfirmed = (typed: string) => typed.trim() === DELETE_WORD;
