// Dear Diary 규칙 — 순수 함수 (화면·저장소 없음). 테스트: tests/diary.test.ts
// 기준: prd v7 6-2, dev/uriduri/prompts/02-Dear-Diary.md 2장
import { addDays, isIsoDate, type IsoDate } from './dates.ts';
import { countChars, isBlank } from './text.ts';

/* ───────── 주 (월요일 시작) ───────── */

/** 그날이 든 주의 월요일 */
export function mondayOf(iso: IsoDate): IsoDate {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = 일요일
  return addDays(iso, -((dow + 6) % 7));
}

/** 월요일부터 일요일까지 7일 */
export function weekDays(monday: IsoDate): IsoDate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export const WEEK_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;
export const WEEK_KO = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** 주 줄 칸 이름 (핸드오프 8장): 'MON7, 월요일 12월 7일, 기록 있음' */
export function dayCellLabel(iso: IsoDate, hasEntry: boolean): string {
  const [, m, d] = iso.split('-').map(Number);
  const i = weekDays(mondayOf(iso)).indexOf(iso);
  return `${WEEK_EN[i]}${d}, ${WEEK_KO[i]}요일 ${m}월 ${d}일${hasEntry ? ', 기록 있음' : ''}`;
}

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
/** 날짜줄 (핸드오프 7장): 'WEDNESDAY, DECEMBER 2, 2026' */
export function datelineEn(iso: IsoDate): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS[dow]}, ${MONTHS[m - 1]} ${d}, ${y}`;
}

/** 주소의 날짜를 볼 수 있는 날로: 형식이 틀리면 오늘, 오늘 뒤면 오늘 */
export function clampDay(iso: string | undefined, today: IsoDate): IsoDate {
  if (!iso || !isIsoDate(iso) || iso > today) return today;
  return iso;
}

/** 시각 → '오후 7:40' */
export function fmtTime(ms: number): string {
  const t = new Date(ms);
  const h = t.getHours();
  const mm = String(t.getMinutes()).padStart(2, '0');
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${mm}`;
}

/* ───────── 그날 대화 순서 ───────── */

type HasEntry = { id: string; createdAt: number };
type HasReply = { id: string; entryId: string; at: number };
export type ThreadItem<E, R> = { kind: 'entry'; at: number; entry: E } | { kind: 'reply'; at: number; reply: R };

/** 그날 기록과 그 기록들에 달린 답글을 시간 순서로 (같은 시각이면 기록 먼저) */
export function dayThread<E extends HasEntry, R extends HasReply>(entries: E[], replies: R[]): ThreadItem<E, R>[] {
  const ids = new Set(entries.map((e) => e.id));
  const items: ThreadItem<E, R>[] = [
    ...entries.map((entry) => ({ kind: 'entry' as const, at: entry.createdAt, entry })),
    ...replies.filter((r) => ids.has(r.entryId)).map((reply) => ({ kind: 'reply' as const, at: reply.at, reply })),
  ];
  return items.sort((a, b) => a.at - b.at || (a.kind === b.kind ? 0 : a.kind === 'entry' ? -1 : 1));
}

/* ───────── 글자 수 ───────── */

export const DIARY_LIMITS = {
  reply: 100, // prd 6-2
  title: 50, // 미정 (핸드오프 7장) → 임시 50자 (02-Dear-Diary 5장)
  body: 2000, // prd에 없음, 예전 내용 칸과 같게
} as const;

/** 답글: 한 줄, 최대 100자, 공백만은 안 됨 */
export function isValidReply(text: string): boolean {
  return !isBlank(text) && !/[\r\n]/.test(text) && countChars(text) <= DIARY_LIMITS.reply;
}
/** 제목: 필수, 한 줄, 최대 50자(임시) */
export function isValidTitle(text: string): boolean {
  return !isBlank(text) && !/[\r\n]/.test(text) && countChars(text) <= DIARY_LIMITS.title;
}

/* ───────── 1면 제안·동의 ───────── */

export type ProposalRow = { entryId: string; proposedBy: string; week: IsoDate; at: number };
export type FrontRow = { week: IsoDate; entryId: string; at: number };
export type FrontState = { proposals: ProposalRow[]; fronts: FrontRow[] };

export type FrontError = 'already_front' | 'already_proposed' | 'not_found' | 'own_proposal';

/** 1면으로 제안. 누구 기록이든 된다. 이미 1면이거나 이미 제안이 걸려 있으면 그대로 */
export function propose(s: FrontState, entryId: string, userId: string, week: IsoDate, at: number): FrontState | FrontError {
  if (s.fronts.some((f) => f.week === week && f.entryId === entryId)) return 'already_front';
  if (s.proposals.some((p) => p.entryId === entryId)) return 'already_proposed';
  return { ...s, proposals: [...s.proposals, { entryId, proposedBy: userId, week, at }] };
}

/** 제안에 답하기. 제안한 사람이 아닌 다른 한 사람만. 좋아요 → 그 주 1면(한 주에 하나라 바뀜), 제안은 사라진다 */
export function answer(s: FrontState, entryId: string, userId: string, yes: boolean, at: number): FrontState | FrontError {
  const p = s.proposals.find((x) => x.entryId === entryId);
  if (!p) return 'not_found';
  if (p.proposedBy === userId) return 'own_proposal';
  const proposals = s.proposals.filter((x) => x !== p);
  if (!yes) return { ...s, proposals };
  const fronts = [...s.fronts.filter((f) => f.week !== p.week), { week: p.week, entryId, at }];
  return { proposals, fronts };
}

/** 기록을 지울 때: 그 기록의 제안을 없애고, 1면이었으면 그 주 1면을 비운다 */
export function dropEntry(s: FrontState, entryId: string): FrontState {
  return { proposals: s.proposals.filter((p) => p.entryId !== entryId), fronts: s.fronts.filter((f) => f.entryId !== entryId) };
}
