// 캘린더·할 일 규칙 — 순수 함수 (화면·저장소 없음). 테스트: tests/calendar.test.ts
// 기준: prd v7 6-3, dev/uriduri/prompts/03-캘린더.md 2장, 시안 screens/Calendar.tsx
import { addDays, type IsoDate } from './dates.ts';
import { mondayOf } from './diary.ts';

/** 'YYYY-MM' */
export type YearMonth = string;

export const monthOf = (iso: IsoDate): YearMonth => iso.slice(0, 7);
export const firstDay = (ym: YearMonth): IsoDate => `${ym}-01`;

export function addMonths(ym: YearMonth, n: number): YearMonth {
  const [y, m] = ym.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
}

export function daysInMonth(ym: YearMonth): number {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export const lastDay = (ym: YearMonth): IsoDate => `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`;

/** 달력 칸: 월요일 시작, 앞뒤 빈칸은 null, 7의 배수 */
/** 달력 칸: 앞은 빈칸. start가 'sun'이면 일요일부터 (설정 > 달력 한 주 시작) */
export function monthCells(ym: YearMonth, start: 'mon' | 'sun' = 'mon'): (IsoDate | null)[] {
  const first = firstDay(ym);
  const lead = (daysBetween(mondayOf(first), first) + (start === 'sun' ? 1 : 0)) % 7;
  const cells: (IsoDate | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth(ym) }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return cells;
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 'December 2026' */
export const monthTitleEn = (ym: YearMonth) => `${MONTHS_EN[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

/** 달 넘기기 끝: 처음 달(방을 만든 달)부터 이번 달 다음 달까지 */
export function monthBounds(firstYm: YearMonth, today: IsoDate): { min: YearMonth; max: YearMonth } {
  const max = addMonths(monthOf(today), 1);
  return { min: firstYm < max ? firstYm : max, max };
}

/** 두 날짜 사이 날 수 (b - a) */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  const t = (s: IsoDate) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/* ───────── 기록 칸 ───────── */

/** 날짜별 첫 기록(먼저 올린 것)과 개수 */
export function entriesByDay<E extends { date: IsoDate; createdAt: number }>(entries: E[]): Map<IsoDate, { first: E; count: number }> {
  const out = new Map<IsoDate, { first: E; count: number }>();
  for (const e of entries) {
    const cur = out.get(e.date);
    if (!cur) out.set(e.date, { first: e, count: 1 });
    else out.set(e.date, { first: e.createdAt < cur.first.createdAt ? e : cur.first, count: cur.count + 1 });
  }
  return out;
}

/** 칸 이름 (핸드오프 8장): '12월 7일, 기록 2개, 할 일 꽃 사기, 오늘' — 칸에 보이는 일정 글자도 읽어 준다 (2026-12-16) */
export function dayCellName(iso: IsoDate, count: number, todos: string[], today: IsoDate): string {
  return `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일${count ? `, 기록 ${count}개` : ''}${todos.length ? `, 할 일 ${todos.join(', ')}` : ''}${iso === today ? ', 오늘' : ''}`;
}

/* ───────── 할 일 ───────── */

export const TODO_MAX = 30; // prd 6-3

type T = { authorId: string; date: IsoDate; endDate?: IsoDate; startTime?: string; done: boolean; createdAt: number };

/** 끝나는 날 (하루짜리는 시작 날) — 연속 일정 2026-12-15 */
export const todoEnd = (t: { date: IsoDate; endDate?: IsoDate }): IsoDate => (t.endDate && t.endDate > t.date ? t.endDate : t.date);
/** 끝나는 날이 맞는지: 없거나 시작 날 뒤 */
export const isValidEnd = (date: IsoDate, end?: IsoDate | null): boolean => !end || end > date;

/** 시간이 맞는지: 둘 다 없거나(종일) 둘 다 있고, 하루짜리면 끝이 시작보다 앞서지 않는다 (2026-12-16) */
export function isValidTimes(date: IsoDate, end: IsoDate | null | undefined, start?: string | null, stop?: string | null): boolean {
  if (!start && !stop) return true;
  const ok = (t?: string | null) => !!t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  return ok(start) && ok(stop) && ((!!end && end > date) || stop! >= start!);
}
/** 한 시간 뒤·앞 (하루를 넘지 않게) */
export function shiftHour(t: string, n: 1 | -1): string {
  const m = Math.min(23 * 60 + 59, Math.max(0, +t.slice(0, 2) * 60 + +t.slice(3) + n * 60));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
/** 시간 글자: '오후 7:00~9:00', 오전·오후가 다르면 '오전 11:00~오후 1:00'. 종일이면 '' */
export function todoTimeText(t: { startTime?: string; endTime?: string }): string {
  if (!t.startTime || !t.endTime) return '';
  const half = (s: string) => (+s.slice(0, 2) < 12 ? '오전' : '오후');
  const hm = (s: string) => `${+s.slice(0, 2) % 12 || 12}:${s.slice(3, 5)}`;
  const a = `${half(t.startTime)} ${hm(t.startTime)}`;
  if (t.startTime === t.endTime) return a;
  return `${a}~${half(t.startTime) === half(t.endTime) ? '' : `${half(t.endTime)} `}${hm(t.endTime)}`;
}
/** 같은 날 안의 순서: 종일 → 시간 순 */
const byTime = (a: { startTime?: string }, b: { startTime?: string }) => (a.startTime ?? '').localeCompare(b.startTime ?? '');

/** 보고 있는 달의 할 일(그 달에 걸친 연속 일정 포함). 이번 달을 볼 때는 지난달 이전의 못 한 일도 남긴다. 끝낸 일은 그 달을 보는 동안 남는다(임시 규칙) */
export function todosInView<X extends T & { id?: string }>(todos: X[], ym: YearMonth, today: IsoDate, kept?: ReadonlySet<string>): X[] {
  const thisMonth = ym === monthOf(today);
  const first = firstDay(ym);
  const last = lastDay(ym);
  // kept: 이 화면에서 방금 끝낸 지난 일. 바로 사라지지 않고 끝낸 일로 남는다
  return todos.filter((t) => (t.date <= last && todoEnd(t) >= first) || (thisMonth && todoEnd(t) < first && (!t.done || (t.id !== undefined && !!kept?.has(t.id)))));
}

/** 묶음 안의 순서: 지난 못 한 일(오래된 순) → 앞으로 할 일(가까운 순) → 끝낸 일(맨 아래) */
export function sortTodos<X extends T>(list: X[]): X[] {
  return [...list].sort((a, b) => Number(a.done) - Number(b.done) || (a.date < b.date ? -1 : a.date > b.date ? 1 : byTime(a, b) || a.createdAt - b.createdAt));
}

/** 내 묶음(위)과 상대 묶음(아래). 같이 하는 일도 적은 사람 묶음 */
export function todoGroups<X extends T & { id?: string }>(todos: X[], ym: YearMonth, today: IsoDate, me: string, kept?: ReadonlySet<string>): { mine: X[]; partner: X[] } {
  const list = todosInView(todos, ym, today, kept);
  return { mine: sortTodos(list.filter((t) => t.authorId === me)), partner: sortTodos(list.filter((t) => t.authorId !== me)) };
}

/** 날짜 자리: 'n일 지남'(흐리게) · '오늘' · '내일' · 그 달이면 '12일' · 다른 달이면 '11월 30일' (시안 dateText)
 *  연속 일정: '12/20~12/21' ('n박 n일'은 넣지 않음, 2026-12-15 대표 결정), 지남은 끝나는 날 기준 */
export function todoDateText(t: { date: IsoDate; endDate?: IsoDate; done: boolean }, ym: YearMonth, today: IsoDate): { text: string; late: boolean } {
  const end = todoEnd(t);
  if (end !== t.date) {
    const late = daysBetween(today, end);
    if (!t.done && late < 0) return { text: `${-late}일 지남`, late: true };
    const md = (d: IsoDate) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    return { text: `${md(t.date)}~${md(end)}`, late: false };
  }
  const diff = daysBetween(today, t.date);
  if (!t.done && diff < 0) return { text: `${-diff}일 지남`, late: true };
  if (diff === 0) return { text: '오늘', late: false };
  if (diff === 1) return { text: '내일', late: false };
  const d = +t.date.slice(8, 10);
  return { text: monthOf(t.date) === ym ? `${d}일` : `${+t.date.slice(5, 7)}월 ${d}일`, late: false };
}

/** 달력 칸에는 하루 세 개까지, 나머지는 '+n개' (2026-12-16 대표 요청) */
export const BAND_MAX = 3;
/** 그 칸에서 안 보이는 일정 수 */
export const moreOn = (bands: Band[], row: number, col: number): number =>
  bands.filter((b) => b.row === row && b.lane >= BAND_MAX && b.from <= col && col <= b.to).length;
export type Band = { id: string; row: number; from: number; to: number; lane: number; openLeft: boolean; openRight: boolean };

/** 달력 칸의 일정 글자 (2026-12-16 대표 요청: 하루짜리·끝낸 일도, 겹치면 아래로 모두 쌓는다): 달력 줄(주)마다 조각. from·to는 0~6 칸, openLeft·openRight는 앞뒤 주로 이어짐 */
export function todoBands(todos: { id: string; date: IsoDate; endDate?: IsoDate; startTime?: string; createdAt?: number }[], cells: (IsoDate | null)[]): Band[] {
  const days = (t: { date: IsoDate; endDate?: IsoDate }) => daysBetween(t.date, todoEnd(t));
  // 먼저 시작한 것 → 긴 것 → 종일 → 시간 순 → 먼저 적은 것
  const list = [...todos].sort((a, b) => daysBetween(b.date, a.date) || days(b) - days(a) || byTime(a, b) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const out: Band[] = [];
  for (let row = 0; row * 7 < cells.length; row++) {
    const week = cells.slice(row * 7, row * 7 + 7);
    const used: [number, number][][] = [];
    for (const t of list) {
      const end = todoEnd(t);
      const cols = week.map((d, c) => (d && d >= t.date && d <= end ? c : -1)).filter((c) => c >= 0);
      if (!cols.length) continue;
      const from = cols[0];
      const to = cols[cols.length - 1];
      let lane = used.findIndex((l) => l.every(([a, b]) => to < a || from > b));
      if (lane < 0) lane = used.push([]) - 1;
      used[lane].push([from, to]);
      out.push({ id: t.id, row, from, to, lane, openLeft: week[from]! > t.date, openRight: week[to]! < end });
    }
  }
  return out;
}
