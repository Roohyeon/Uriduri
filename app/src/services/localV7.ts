// v7 데이터의 기기 안 구현 (기록·하트·답글·1면·할 일). local.ts가 같은 저장소(localStorage 'uriduri.local.db')에 붙인다.
// 사진만 entryPhotos.ts (Supabase Storage 또는 이 브라우저).
import { answer, dropEntry, isValidReply, isValidTitle, mondayOf, propose, DIARY_LIMITS } from '../lib/diary';
import { addDays, isIsoDate } from '../lib/dates';
import { isValidEnd, isValidTimes } from '../lib/calendar';
import { countChars, isValidText } from '../lib/text';
import { entryPhotoUrl, peekEntryPhotoUrl, putEntryPhoto, removeEntryPhoto } from './entryPhotos';
import { BackendError, type BackendV7, type Entry, type Front, type FrontProposal, type Heart, type Reply, type Todo } from './types';

export type V7Tables = {
  entries: Record<string, Entry>;
  hearts: Heart[];
  entryReplies: Record<string, Reply>;
  /** 방별 1면 제안·1면 */
  frontProposals: Record<string, FrontProposal[]>;
  fronts: Record<string, Front[]>;
  todos: Record<string, Todo>;
};
export const emptyV7 = (): V7Tables => ({ entries: {}, hearts: [], entryReplies: {}, frontProposals: {}, fronts: {}, todos: {} });

/** 방 하나의 v7 데이터를 지운다. 지울 사진 경로를 돌려준다 */
export function wipeRoomV7(db: V7Tables, roomId: string): string[] {
  const ids = new Set(Object.values(db.entries).filter((e) => e.roomId === roomId).map((e) => e.id));
  const paths = [...ids].map((id) => db.entries[id].photoPath);
  ids.forEach((id) => delete db.entries[id]);
  db.hearts = db.hearts.filter((h) => !ids.has(h.entryId));
  Object.keys(db.entryReplies).forEach((k) => ids.has(db.entryReplies[k].entryId) && delete db.entryReplies[k]);
  delete db.frontProposals[roomId];
  delete db.fronts[roomId];
  Object.keys(db.todos).forEach((k) => db.todos[k].roomId === roomId && delete db.todos[k]);
  return paths;
}

const DB_KEY = 'uriduri.local.db';
const TODO_MAX = 30; // prd 6-3

type Ctx<DB extends V7Tables> = {
  load: () => DB;
  save: (db: DB) => void;
  me: () => string;
  roomId: (db: DB) => string;
  failIf: (op: string) => void;
  /** 개발용 느린 연결 흉내 */
  slow: () => Promise<void>;
};

export function createLocalV7<DB extends V7Tables>({ load, save, me, roomId, failIf, slow }: Ctx<DB>): BackendV7 {
  const uid = () => crypto.randomUUID();
  /** 내 방의 기록 */
  const entryOf = (db: DB, id: string) => {
    const e = db.entries[id];
    if (!e || e.roomId !== roomId(db)) throw new BackendError('forbidden');
    return e;
  };
  const mine = (db: DB, id: string) => {
    const e = entryOf(db, id);
    if (e.authorId !== me()) throw new BackendError('forbidden', '내 기록만');
    return e;
  };
  const checkText = (title: string, body?: string) => {
    if (!isValidTitle(title)) throw new BackendError('invalid', '제목');
    if (body && countChars(body) > DIARY_LIMITS.body) throw new BackendError('invalid', '내용');
  };
  const frontState = (db: DB, rid: string) => ({ proposals: db.frontProposals[rid] ?? [], fronts: db.fronts[rid] ?? [] });
  const setFront = (db: DB, rid: string, s: { proposals: FrontProposal[]; fronts: Front[] }) => {
    db.frontProposals[rid] = s.proposals;
    db.fronts[rid] = s.fronts;
  };

  return {
    async listWeek(monday) {
      await slow();
      failIf('load');
      const db = load();
      const rid = roomId(db);
      const end = addDays(monday, 6);
      const entries = Object.values(db.entries).filter((e) => e.roomId === rid && e.date >= monday && e.date <= end);
      const ids = new Set(entries.map((e) => e.id));
      const fs = frontState(db, rid);
      return {
        entries,
        hearts: db.hearts.filter((h) => ids.has(h.entryId)),
        replies: Object.values(db.entryReplies).filter((r) => ids.has(r.entryId)),
        proposals: fs.proposals.filter((p) => ids.has(p.entryId)),
        front: fs.fronts.find((f) => f.week === monday) ?? null,
      };
    },
    async listEntries(from, to) {
      await slow();
      failIf('load');
      const db = load();
      const rid = roomId(db);
      return Object.values(db.entries).filter((e) => e.roomId === rid && e.date >= from && e.date <= to);
    },
    async addEntry(input) {
      await slow();
      failIf('publish');
      checkText(input.title, input.body);
      if (!isIsoDate(input.date)) throw new BackendError('invalid', '날짜');
      const db = load();
      const rid = roomId(db); // 혼자여도 쓸 수 있다 (prd 6-2)
      const id = uid();
      const photoPath = `${rid}/${id}.jpg`;
      await putEntryPhoto(photoPath, input.photo.blob, input.onProgress);
      const now = Date.now();
      const e: Entry = {
        id,
        roomId: rid,
        authorId: me(),
        date: input.date,
        createdAt: now,
        updatedAt: now,
        photoPath,
        photoW: input.photo.w,
        photoH: input.photo.h,
        title: input.title.trim(),
        body: input.body?.trim() || undefined,
      };
      const fresh = load(); // 사진을 올리는 동안 바뀌었을 수 있다
      fresh.entries[id] = e;
      save(fresh);
      return e;
    },
    async updateEntry(id, patch) {
      await slow();
      failIf('update');
      checkText(patch.title, patch.body);
      const e = mine(load(), id);
      if (patch.photo) await putEntryPhoto(e.photoPath, patch.photo.blob);
      const fresh = load();
      const next: Entry = {
        ...fresh.entries[id],
        title: patch.title.trim(),
        body: patch.body?.trim() || undefined,
        ...(patch.photo ? { photoW: patch.photo.w, photoH: patch.photo.h } : {}),
        updatedAt: Date.now(),
      };
      fresh.entries[id] = next;
      save(fresh);
      return next;
    },
    async deleteEntry(id) {
      failIf('delete');
      const db = load();
      const e = mine(db, id);
      await removeEntryPhoto(e.photoPath);
      const fresh = load();
      delete fresh.entries[id];
      fresh.hearts = fresh.hearts.filter((h) => h.entryId !== id);
      Object.keys(fresh.entryReplies).forEach((k) => fresh.entryReplies[k].entryId === id && delete fresh.entryReplies[k]);
      setFront(fresh, e.roomId, dropEntry(frontState(fresh, e.roomId), id));
      save(fresh);
    },
    async toggleHeart(entryId) {
      const db = load();
      entryOf(db, entryId); // 없는 기록이면 여기서 멈춘다
      // 내 기록에도 하트를 누를 수 있다 (2026-12-14 사용자 요청)
      const on = !db.hearts.some((h) => h.entryId === entryId && h.userId === me());
      db.hearts = on ? [...db.hearts, { entryId, userId: me(), at: Date.now() }] : db.hearts.filter((h) => !(h.entryId === entryId && h.userId === me()));
      save(db);
      return on;
    },
    async addReply(entryId, text) {
      failIf('reply');
      if (!isValidReply(text)) throw new BackendError('invalid', '답글');
      const db = load();
      entryOf(db, entryId); // 없는 기록이면 여기서 멈춘다. 내 기록에도 답글을 남길 수 있다 (2026-12-14 사용자 요청)
      const r: Reply = { id: uid(), entryId, authorId: me(), text: text.trim(), at: Date.now() };
      db.entryReplies[r.id] = r;
      save(db);
      return r;
    },
    async updateReply(id, text) {
      failIf('reply');
      if (!isValidReply(text)) throw new BackendError('invalid', '답글');
      const db = load();
      const r = db.entryReplies[id];
      if (!r || r.authorId !== me()) throw new BackendError('forbidden', '내 답글만');
      db.entryReplies[id] = { ...r, text: text.trim(), updatedAt: Date.now() };
      save(db);
    },
    async deleteReply(id) {
      const db = load();
      const r = db.entryReplies[id];
      if (!r || r.authorId !== me()) throw new BackendError('forbidden', '내 답글만');
      delete db.entryReplies[id];
      save(db);
    },
    async proposeFront(entryId) {
      const db = load();
      const e = entryOf(db, entryId);
      const next = propose(frontState(db, e.roomId), entryId, me(), mondayOf(e.date), Date.now());
      if (typeof next === 'string') return; // 이미 1면이거나 제안이 걸려 있으면 그대로
      setFront(db, e.roomId, next);
      save(db);
    },
    async answerFront(entryId, yes) {
      const db = load();
      const e = entryOf(db, entryId);
      const next = answer(frontState(db, e.roomId), entryId, me(), yes, Date.now());
      if (typeof next === 'string') throw new BackendError(next);
      setFront(db, e.roomId, next);
      save(db);
    },
    async getFront(monday) {
      const db = load();
      return frontState(db, roomId(db)).fronts.find((f) => f.week === monday) ?? null;
    },
    entryPhotoUrl,
    peekEntryPhotoUrl,
    onChange(cb) {
      // 같은 브라우저의 다른 창(상대)이 저장하면 storage 이벤트가 온다. 서버로 옮기면 실시간 구독으로 바꾼다
      const on = (e: StorageEvent) => {
        if (e.key === null || e.key === DB_KEY) cb();
      };
      window.addEventListener('storage', on);
      return () => window.removeEventListener('storage', on);
    },

    async listTodos() {
      await slow();
      failIf('load');
      const db = load();
      const rid = roomId(db);
      return Object.values(db.todos).filter((t) => t.roomId === rid && (t.authorId === me() || !t.hidden)); // 숨긴 일은 적은 사람만
    },
    async addTodo(text, date, more) {
      if (!isValidText(text, TODO_MAX)) throw new BackendError('invalid', '할 일');
      if (!isIsoDate(date)) throw new BackendError('invalid', '날짜');
      if (more?.endDate && (!isIsoDate(more.endDate) || !isValidEnd(date, more.endDate))) throw new BackendError('invalid', '끝나는 날');
      if (!isValidTimes(date, more?.endDate, more?.startTime, more?.endTime) || (more?.hidden && more.shared)) throw new BackendError('invalid', '시간');
      const db = load();
      const t: Todo = {
        id: uid(),
        roomId: roomId(db),
        authorId: me(),
        text: text.trim(),
        date,
        ...(more?.endDate ? { endDate: more.endDate } : {}),
        ...(more?.startTime && more.endTime ? { startTime: more.startTime, endTime: more.endTime } : {}),
        ...(more?.shared ? { shared: true } : {}),
        ...(more?.hidden ? { hidden: true } : {}),
        done: false,
        createdAt: Date.now(),
      };
      db.todos[t.id] = t;
      save(db);
      return t;
    },
    async updateTodo(id, patch) {
      if (patch.text !== undefined && !isValidText(patch.text, TODO_MAX)) throw new BackendError('invalid', '할 일');
      if (patch.date !== undefined && !isIsoDate(patch.date)) throw new BackendError('invalid', '날짜');
      const db = load();
      const t = db.todos[id];
      // 공통은 둘 다, 아니면 적은 사람만. 공통 켜고 끄기는 적은 사람만
      if (!t || (t.authorId !== me() && !t.shared) || ((patch.shared !== undefined || patch.hidden !== undefined) && t.authorId !== me())) throw new BackendError('forbidden', '적은 사람만');
      const next: Todo = {
        ...t,
        ...(patch.text !== undefined ? { text: patch.text.trim() } : {}),
        ...(patch.date !== undefined ? { date: patch.date } : {}),
        ...(patch.done !== undefined ? { done: patch.done, doneAt: patch.done ? Date.now() : undefined } : {}),
        ...(patch.shared !== undefined ? { shared: patch.shared } : {}),
        ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
        ...(patch.startTime !== undefined ? { startTime: patch.startTime ?? undefined } : {}),
        ...(patch.endTime !== undefined ? { endTime: patch.endTime ?? undefined } : {}),
      };
      if (patch.endDate !== undefined) {
        if (patch.endDate) next.endDate = patch.endDate;
        else delete next.endDate;
      }
      if (next.endDate && (!isIsoDate(next.endDate) || !isValidEnd(next.date, next.endDate))) throw new BackendError('invalid', '끝나는 날');
      if (!isValidTimes(next.date, next.endDate, next.startTime, next.endTime) || (next.hidden && next.shared)) throw new BackendError('invalid', '시간');
      db.todos[id] = next;
      save(db);
    },
    async deleteTodo(id) {
      const db = load();
      const t = db.todos[id];
      if (!t || (t.authorId !== me() && !t.shared)) throw new BackendError('forbidden', '적은 사람만');
      delete db.todos[id];
      save(db);
    },
  };
}
