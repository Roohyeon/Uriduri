// 아직 발행하지 않은 기사 글 (기획서 6-1: 오늘 이후 날짜는 써서 저장만) — 글자만 이 기기에 날짜별로 남긴다.
// 사진은 크기가 커서 남기지 않는다(틀을 닫으면 다시 고른다). 캘린더의 "저장만 한 날" 점도 이것을 본다.
import type { FiveW } from '../services/types.ts';
import type { IsoDate } from './dates.ts';

export type Draft = { memo: string; body: string; fiveW: FiveW; mode: 'free' | 'fiveW' };

const PREFIX = 'uriduri.draft.v1.';
const key = (roomId: string, userId: string, iso: IsoDate) => `${PREFIX}${roomId}.${userId}.${iso}`;
/** 예전 일기 본문(일기면 빈 곳을 눌러 쓰던 글) — 내용 칸으로 합쳤으므로 처음 한 번 옮겨 온다 */
const oldNoteKey = (roomId: string, iso: IsoDate) => `uriduri.diary.note.v1.${roomId}.${iso}`;

export const emptyDraft = (): Draft => ({ memo: '', body: '', fiveW: {}, mode: 'free' });
const isEmpty = (d: Draft) => !d.memo.trim() && !d.body.trim() && !Object.values(d.fiveW).some((v) => v?.trim());

export function loadDraft(roomId: string, userId: string, iso: IsoDate): Draft {
  try {
    const raw = localStorage.getItem(key(roomId, userId, iso));
    if (raw) return { ...emptyDraft(), ...JSON.parse(raw) };
    const note = localStorage.getItem(oldNoteKey(roomId, iso));
    return note ? { ...emptyDraft(), body: note } : emptyDraft();
  } catch {
    return emptyDraft();
  }
}

export function saveDraft(roomId: string, userId: string, iso: IsoDate, d: Draft) {
  try {
    if (isEmpty(d)) localStorage.removeItem(key(roomId, userId, iso));
    else localStorage.setItem(key(roomId, userId, iso), JSON.stringify(d));
  } catch { /* 저장이 막힌 브라우저: 틀 안에만 남는다 */ }
}

/** 발행하면 지운다 (예전 일기 본문도 함께) */
export function clearDraft(roomId: string, userId: string, iso: IsoDate) {
  try {
    localStorage.removeItem(key(roomId, userId, iso));
    localStorage.removeItem(oldNoteKey(roomId, iso));
  } catch { /* 무시 */ }
}

/** 저장만 해 둔 기사 글이 있는 날짜들 (캘린더 점) */
export function draftDates(roomId: string, userId: string): Set<IsoDate> {
  const out = new Set<IsoDate>();
  try {
    const head = `${PREFIX}${roomId}.${userId}.`;
    for (const k of Object.keys(localStorage)) if (k.startsWith(head)) out.add(k.slice(head.length));
  } catch { /* 무시 */ }
  return out;
}
