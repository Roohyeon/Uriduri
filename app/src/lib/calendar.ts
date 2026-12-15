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

/** 칸 이름 (핸드오프 8장): '12월 7일, 기록 2개, 할 일 있음, 오늘' */
export function dayCellName(iso: IsoDate, count: number, hasTodo: boolean, today: IsoDate): string {
  return `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일${count ? `, 기록 ${count}개` : ''}${hasTodo ? ', 할 일 있음' : ''}${iso === today ? ', 오늘' : ''}`;
}

/* ───────── 할 일 ───────── */

export const TODO_MAX = 30; // prd 6-3

type T = { authorId: string; date: IsoDate; endDate?: IsoDate; done: boolean; createdAt: number };

/** 끝나는 날 (하루짜리는 시작 날) — 연속 일정 2026-12-15 */
export const todoEnd = (t: { date: IsoDate; endDate?: IsoDate }): IsoDate => (t.endDate && t.endDate > t.date ? t.endDate : t.date);
/** 끝나는 날이 맞는지: 없거나 시작 날 뒤 */
export const isValidEnd = (date: IsoDate, end?: IsoDate | null): boolean => !end || end > date;
/** '1박 2일' (하루짜리는 '') */
export function nightsText(date: IsoDate, end: IsoDate): string {
  const n = daysBetween(date, end);
  return n > 0 ? `${n}박 ${n + 1}일` : '';
}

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
  return [...list].sort((a, b) => Number(a.done) - Number(b.done) || (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt));
}

/** 내 묶음(위)과 상대 묶음(아래). 같이 하는 일도 적은 사람 묶음 */
export function todoGroups<X extends T & { id?: string }>(todos: X[], ym: YearMonth, today: IsoDate, me: string, kept?: ReadonlySet<string>): { mine: X[]; partner: X[] } {
  const list = todosInView(todos, ym, today, kept);
  return { mine: sortTodos(list.filter((t) => t.authorId === me)), partner: sortTodos(list.filter((t) => t.authorId !== me)) };
}

/** 날짜 자리: 'n일 지남'(흐리게) · '오늘' · '내일' · 그 달이면 '12일' · 다른 달이면 '11월 30일' (시안 dateText)
 *  연속 일정: '12/20~12/21 · 1박 2일', 지남은 끝나는 날 기준 */
export function todoDateText(t: { date: IsoDate; endDate?: IsoDate; done: boolean }, ym: YearMonth, today: IsoDate): { text: string; late: boolean } {
  const end = todoEnd(t);
  if (end !== t.date) {
    const late = daysBetween(today, end);
    if (!t.done && late < 0) return { text: `${-late}일 지남`, late: true };
    const md = (d: IsoDate) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
    return { text: `${md(t.date)}~${md(end)} · ${nightsText(t.date, end)}`, late: false };
  }
  const diff = daysBetween(today, t.date);
  if (!t.done && diff < 0) return { text: `${-diff}일 지남`, late: true };
  if (diff === 0) return { text: '오늘', late: false };
  if (diff === 1) return { text: '내일', late: false };
  const d = +t.date.slice(8, 10);
  return { text: monthOf(t.date) === ym ? `${d}일` : `${+t.date.slice(5, 7)}월 ${d}일`, late: false };
}

/** 할 일 점을 찍을 날 (그 달의 못 한 하루짜리 일. 연속 일정은 띠로) */
export function todoDays(todos: { date: IsoDate; endDate?: IsoDate; done: boolean }[], ym: YearMonth): Set<IsoDate> {
  return new Set(todos.filter((t) => !t.done && todoEnd(t) === t.date && monthOf(t.date) === ym).map((t) => t.date));
}

export const BAND_LANES = 2; // 한 주에 겹쳐 그리는 띠는 두 줄까지 (칸이 작다)
export type Band = { id: string; row: number; from: number; to: number; lane: number; openLeft: boolean; openRight: boolean };

/** 연속 일정 띠 (2026-12-15 대표 결정): 달력 줄(주)마다 조각. from·to는 0~6 칸, openLeft·openRight는 앞뒤 주로 이어짐 */
export function todoBands(todos: { id: string; date: IsoDate; endDate?: IsoDate; done: boolean }[], cells: (IsoDate | null)[]): Band[] {
  const ranges = todos
    .filter((t) => !t.done && todoEnd(t) !== t.date)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : todoEnd(b) < todoEnd(a) ? -1 : 1));
  const out: Band[] = [];
  for (let row = 0; row * 7 < cells.length; row++) {
    const week = cells.slice(row * 7, row * 7 + 7);
    const used: [number, number][][] = Array.from({ length: BAND_LANES }, () => []);
    for (const t of ranges) {
      const end = todoEnd(t);
      const cols = week.map((d, c) => (d && d >= t.date && d <= end ? c : -1)).filter((c) => c >= 0);
      if (!cols.length) continue;
      const from = cols[0];
      const to = cols[cols.length - 1];
      const lane = used.findIndex((l) => l.every(([a, b]) => to < a || from > b));
      if (lane < 0) continue;
      used[lane].push([from, to]);
      out.push({ id: t.id, row, from, to, lane, openLeft: week[from]! > t.date, openRight: week[to]! < end });
    }
  }
  return out;
}
