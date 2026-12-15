// 로컬 모드 (묶음 2~4): 이 브라우저 안에만 저장한다. 묶음 5에서 supabase.ts로 바뀐다.
// - 데이터: localStorage 'uriduri.local.db'
// - 사진: IndexedDB 'uriduri-local' / 'photos'
// - 로그인: 가짜. 개발용 "사람 바꾸기"(A ↔ B)로 두 사람을 한 브라우저에서 흉내 낸다.
// - 실패 흉내: localStorage 'uriduri.local.fail' = 'publish' | 'load'(목록) | 'room'(방 정보) | 'delete' | 'update'
import { inviteStatus, newToken, INVITE_TTL_MS } from '../lib/invite';
import { LIMITS, isValidText, countChars } from '../lib/text';
import type { StampShape } from '../data';
import { isIsoDate } from '../lib/dates';
import { clearDiaryPhotos } from './diaryPhotos';
import { clearEntryPhotos, removeEntryPhoto } from './entryPhotos';
import { createLocalV7, emptyV7, wipeRoomV7, type V7Tables } from './localV7';
import {
  BackendError,
  type Backend,
  type Invite,
  type PeekResult,
  type Position,
  type Profile,
  type Provider,
  type ReceiptInput,
  type ReceiptRec,
  type RoomInfo,
  type User,
  type EventRec,
  type StampRec,
  type HomeItem,
} from './types';

type InviteRow = { token: string; roomId: string; createdAt: number; usedBy?: string; revokedAt?: number };
type RoomRow = { id: string; createdBy: string; anniversary: string; nextNo: number; joinNoticeSeen: boolean };
type DB = V7Tables & {
  profiles: Record<string, Profile>;
  rooms: Record<string, RoomRow>;
  members: { roomId: string; userId: string; joinedAt: number }[];
  invites: Record<string, InviteRow>;
  receipts: Record<string, ReceiptRec>;
  positions: Record<string, Position>;
  reads: { userId: string; receiptId: string }[];
  events: EventRec[];
  /** 방별 홈 알약 (할 일·버킷리스트) */
  homeItems: Record<string, HomeItem[]>;
};

const DB_KEY = 'uriduri.local.db';
const SHAPES: StampShape[] = ['circle', 'heart', 'triangle'];
const PERSON_KEY = 'uriduri.local.person';
const empty = (): DB => ({ ...emptyV7(), profiles: {}, rooms: {}, members: [], invites: {}, receipts: {}, positions: {}, reads: [], events: [], homeItems: {} });

/** 예전에 저장한 기사 글에는 답글·찜·대표 칸이 없다 → 빈 값으로 채운다 */
const normalize = (r: ReceiptRec): ReceiptRec => ({ ...r, replies: r.replies ?? [], likes: r.likes ?? [], picks: r.picks ?? [] });
const likedBy = (r: ReceiptRec, userId: string) => r.likes.some((l) => l.userId === userId);

function load(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    const db: DB = raw ? { ...empty(), ...JSON.parse(raw) } : empty();
    for (const id of Object.keys(db.receipts)) db.receipts[id] = normalize(db.receipts[id]);
    return db;
  } catch {
    return empty();
  }
}
function save(db: DB) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}
const uid = () => crypto.randomUUID();

// 창마다 다른 사람으로 열기: 주소에 ?as=A 또는 ?as=B를 붙이면 그 창(탭)만 그 사람이 된다 (sessionStorage)
try {
  const as = new URLSearchParams(window.location.search).get('as')?.toUpperCase();
  if (as === 'A' || as === 'B') sessionStorage.setItem(PERSON_KEY, as);
  // 주소에 없으면 창을 열 때의 사람으로 이 창을 고정한다 (2026-12-14).
  // 그러지 않으면 다른 창에서 사람을 바꿀 때 이 창은 화면은 그대로인데 속만 다른 사람이 되어, 하트·답글이 "내 기록"으로 거절됐다
  else if (!sessionStorage.getItem(PERSON_KEY)) sessionStorage.setItem(PERSON_KEY, localStorage.getItem(PERSON_KEY) === 'B' ? 'B' : 'A');
} catch { /* 저장소를 못 쓰면 기본값 */ }

/** 개발용: 지금 흉내 내는 사람 (A 또는 B). 창에 정해 둔 사람이 먼저, 없으면 브라우저 전체 값 */
export function localPerson(): 'A' | 'B' {
  const p = sessionStorage.getItem(PERSON_KEY) ?? localStorage.getItem(PERSON_KEY);
  return p === 'B' ? 'B' : 'A';
}
export function switchLocalPerson() {
  const next = localPerson() === 'A' ? 'B' : 'A';
  localStorage.setItem(PERSON_KEY, next);
  sessionStorage.setItem(PERSON_KEY, next);
}
/** sessionStorage를 비우되 이 창의 사람은 남긴다 */
function clearSessionKeepPerson() {
  const p = sessionStorage.getItem(PERSON_KEY);
  sessionStorage.clear();
  if (p) sessionStorage.setItem(PERSON_KEY, p);
}
const sessionKey = () => `uriduri.local.session.${localPerson()}`;

function failIf(op: string) {
  if (localStorage.getItem('uriduri.local.fail') === op) throw new BackendError('network', `로컬 실패 흉내: ${op}`);
}
/** 개발용 느린 연결 흉내: localStorage 'uriduri.local.slow' = 밀리초 (불러오는 중·올리는 중 상태 확인용) */
async function slow() {
  const ms = Number(localStorage.getItem('uriduri.local.slow')) || 0;
  if (ms > 0) await new Promise((r) => setTimeout(r, Math.min(ms, 10000)));
}

// ───────── 사진 저장 (IndexedDB) ─────────
function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('uriduri-local', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbDo<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction('photos', mode).objectStore('photos'));
    // 연결을 닫아 둬야 "전부 초기화"가 막히지 않는다
    req.onsuccess = () => { resolve(req.result); db.close(); };
    req.onerror = () => { reject(req.error); db.close(); };
  });
}
const urlCache = new Map<string, string>();

// ───────── 개발용 초기화 ─────────
/** 방 하나와 딸린 데이터·사진을 지운다 */
async function wipeRoom(db: DB, roomId: string) {
  const recs = Object.values(db.receipts).filter((r) => r.roomId === roomId);
  for (const r of recs) await idbDo('readwrite', (s) => s.delete(r.photoPath));
  const ids = new Set(recs.map((r) => r.id));
  ids.forEach((id) => { delete db.receipts[id]; delete db.positions[id]; });
  db.reads = db.reads.filter((r) => !ids.has(r.receiptId));
  db.members = db.members.filter((m) => m.roomId !== roomId);
  Object.keys(db.invites).forEach((t) => { if (db.invites[t].roomId === roomId) delete db.invites[t]; });
  delete db.rooms[roomId];
  delete db.homeItems[roomId];
  for (const path of wipeRoomV7(db, roomId)) await removeEntryPhoto(path); // v7 기록·할 일
}

/** 지금 흉내 내는 사람(A 또는 B)의 계정(카카오·구글 둘 다)을 지운다. 방에 아무도 안 남으면 방도 지운다 */
export async function resetLocalPerson() {
  const person = localPerson();
  const db = load();
  const mine = (id: string) => id.startsWith(`${person}-`);
  const rooms = new Set(db.members.filter((m) => mine(m.userId)).map((m) => m.roomId));
  db.members = db.members.filter((m) => !mine(m.userId));
  for (const roomId of rooms) {
    if (!db.members.some((m) => m.roomId === roomId)) await wipeRoom(db, roomId);
  }
  Object.keys(db.profiles).forEach((id) => { if (mine(id)) delete db.profiles[id]; });
  db.reads = db.reads.filter((r) => !mine(r.userId));
  save(db);
  localStorage.removeItem(`uriduri.local.session.${person}`);
  // 로그인 전에 적은 값·멈춘 단계·지난 로그인 방식 (services/index.ts, 사람마다 따로)
  Object.keys(localStorage).filter((k) => k.startsWith('uriduri.') && k.endsWith(`.${person}`) && !k.startsWith('uriduri.local.')).forEach((k) => localStorage.removeItem(k));
  clearSessionKeepPerson();
}

/** 이 브라우저의 우리두리 데이터를 전부 지운다 */
export async function resetAllLocal() {
  Object.keys(localStorage).filter((k) => k.startsWith('uriduri.')).forEach((k) => localStorage.removeItem(k));
  clearSessionKeepPerson();
  urlCache.forEach((u) => URL.revokeObjectURL(u));
  urlCache.clear();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('uriduri-local');
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
  await clearDiaryPhotos(); // 홈 카메라로 찍은 사진
  await clearEntryPhotos(); // v7 기록 사진
}

// ───────── 구현 ─────────
export function createLocalBackend(): Backend {
  const me = (): string => {
    const p = localStorage.getItem(sessionKey());
    if (!p) throw new BackendError('auth', '로그인이 필요해요');
    return `${localPerson()}-${p}`;
  };
  const myRoomId = (db: DB) => db.members.find((m) => m.userId === me())?.roomId;
  const roomOrThrow = (db: DB) => {
    const id = myRoomId(db);
    if (!id || !db.rooms[id]) throw new BackendError('no_room');
    return db.rooms[id];
  };
  const membersOf = (db: DB, roomId: string) => db.members.filter((m) => m.roomId === roomId);
  const activeInvite = (db: DB, roomId: string) =>
    Object.values(db.invites).find((i) => i.roomId === roomId && !i.usedBy && i.revokedAt === undefined);
  const makeInvite = (db: DB, roomId: string): Invite => {
    Object.values(db.invites).forEach((i) => { if (i.roomId === roomId && !i.usedBy && i.revokedAt === undefined) i.revokedAt = Date.now(); });
    const row: InviteRow = { token: newToken(), roomId, createdAt: Date.now() };
    db.invites[row.token] = row;
    return { token: row.token, expiresAt: row.createdAt + INVITE_TTL_MS };
  };
  const checkInput = (input: ReceiptInput) => {
    if (!isValidText(input.memo, LIMITS.memo)) throw new BackendError('invalid', '메모');
    if (input.place && countChars(input.place) > LIMITS.place) throw new BackendError('invalid', '장소');
    if (!isIsoDate(input.date)) throw new BackendError('invalid', '날짜');
  };
  const peek = (db: DB, token: string): PeekResult => {
    const inv = db.invites[token];
    const roomId = inv?.roomId;
    const status = inviteStatus(inv, {
      now: Date.now(),
      userId: me(),
      userRoomId: myRoomId(db),
      memberCount: roomId ? membersOf(db, roomId).length : 0,
    });
    const creator = roomId ? db.rooms[roomId]?.createdBy : undefined;
    const res: PeekResult = { status, creatorNickname: creator ? db.profiles[creator]?.nickname : undefined };
    if (status === 'other_room') {
      const mine = myRoomId(db)!;
      res.ifFree = inviteStatus(inv, { now: Date.now(), userId: me(), memberCount: roomId ? membersOf(db, roomId).length : 0 });
      res.alone = membersOf(db, mine).length === 1;
    }
    return res;
  };

  return {
    mode: 'local',
    ...createLocalV7<DB>({ load, save, me, roomId: (db) => roomOrThrow(db).id, failIf, slow }),

    async getUser(): Promise<User | null> {
      const p = localStorage.getItem(sessionKey()) as Provider | null;
      return p ? { id: `${localPerson()}-${p}`, provider: p } : null;
    },
    async signIn(provider) {
      failIf('signin'); // 로그인 실패 흉내 (개발용 스위치)
      await slow();
      localStorage.setItem(sessionKey(), provider);
    },
    async signOut() {
      localStorage.removeItem(sessionKey());
    },

    async getProfile() {
      return load().profiles[me()] ?? null;
    },
    async saveNickname(nickname) {
      if (!isValidText(nickname, LIMITS.nickname)) throw new BackendError('invalid', '닉네임');
      const db = load();
      const prev = db.profiles[me()];
      db.profiles[me()] = { id: me(), nickname: nickname.trim(), gender: prev?.gender, roomDeletedNotice: prev?.roomDeletedNotice ?? false };
      save(db);
    },
    async saveGender(gender) {
      if (gender !== 'female' && gender !== 'male') throw new BackendError('invalid', '성별');
      const db = load();
      const prev = db.profiles[me()];
      if (!prev) throw new BackendError('invalid', '닉네임 먼저');
      db.profiles[me()] = { ...prev, gender };
      save(db);
    },
    async clearRoomDeletedNotice() {
      const db = load();
      if (db.profiles[me()]) db.profiles[me()].roomDeletedNotice = false;
      save(db);
    },

    async getMyRoom(): Promise<RoomInfo | null> {
      failIf('room');
      const db = load();
      const id = myRoomId(db);
      const room = id ? db.rooms[id] : undefined;
      if (!room) return null;
      return {
        id: room.id,
        createdBy: room.createdBy,
        anniversary: room.anniversary,
        joinNoticeSeen: room.joinNoticeSeen,
        members: membersOf(db, room.id).map((m) => ({ id: m.userId, nickname: db.profiles[m.userId]?.nickname ?? '', gender: db.profiles[m.userId]?.gender })),
        createdAt: Math.min(...db.members.filter((m) => m.roomId === room.id).map((m) => m.joinedAt)), // 만든 사람이 들어온 시각 = 방을 만든 시각
      };
    },
    async createRoom(anniversary) {
      const db = load();
      if (myRoomId(db)) throw new BackendError('has_room');
      if (!isIsoDate(anniversary)) throw new BackendError('invalid', '사귄 날');
      const room: RoomRow = { id: uid(), createdBy: me(), anniversary, nextNo: 1, joinNoticeSeen: false };
      db.rooms[room.id] = room;
      db.members.push({ roomId: room.id, userId: me(), joinedAt: Date.now() });
      const inv = makeInvite(db, room.id);
      save(db);
      return inv;
    },
    async currentInvite() {
      const db = load();
      const room = roomOrThrow(db);
      const inv = activeInvite(db, room.id);
      if (!inv || Date.now() - inv.createdAt >= INVITE_TTL_MS) return null;
      return { token: inv.token, expiresAt: inv.createdAt + INVITE_TTL_MS };
    },
    async newInvite() {
      const db = load();
      const room = roomOrThrow(db);
      if (membersOf(db, room.id).length >= 2) throw new BackendError('full');
      const inv = makeInvite(db, room.id);
      save(db);
      return inv;
    },
    async peekInvite(token) {
      return peek(load(), token);
    },
    async acceptInvite(token) {
      const db = load();
      const res = peek(db, token);
      if (res.status !== 'ok') return res;
      const inv = db.invites[token];
      inv.usedBy = me();
      db.members.push({ roomId: inv.roomId, userId: me(), joinedAt: Date.now() });
      save(db);
      return res;
    },
    async switchRoomByInvite(token) {
      const res = peek(load(), token);
      if (res.status !== 'other_room' || res.ifFree !== 'ok' || !res.alone) return res;
      await this.deleteRoom('삭제');
      return this.acceptInvite(token);
    },
    async setAnniversary(date) {
      if (!isIsoDate(date)) throw new BackendError('invalid', '사귄 날');
      const db = load();
      roomOrThrow(db).anniversary = date;
      save(db);
    },
    async markJoinNoticeSeen() {
      const db = load();
      roomOrThrow(db).joinNoticeSeen = true;
      save(db);
    },

    async listReceipts() {
      failIf('load');
      const db = load();
      const roomId = roomOrThrow(db).id;
      return Object.values(db.receipts).filter((r) => r.roomId === roomId);
    },
    async listReads() {
      return load().reads.filter((r) => r.userId === me()).map((r) => r.receiptId);
    },
    async markRead(receiptId) {
      const db = load();
      if (!db.reads.some((r) => r.userId === me() && r.receiptId === receiptId)) db.reads.push({ userId: me(), receiptId });
      save(db);
    },
    async listPositions() {
      const db = load();
      const roomId = roomOrThrow(db).id;
      return Object.fromEntries(Object.entries(db.positions).filter(([id]) => db.receipts[id]?.roomId === roomId));
    },
    async savePosition(receiptId, pos) {
      const db = load();
      if (db.receipts[receiptId]?.roomId !== roomOrThrow(db).id) throw new BackendError('forbidden');
      db.positions[receiptId] = pos;
      save(db);
    },
    async publishReceipt(input) {
      failIf('publish');
      checkInput(input);
      const db = load();
      const room = roomOrThrow(db);
      if (membersOf(db, room.id).length < 2) throw new BackendError('alone'); // D29
      const id = uid();
      const photoPath = `${room.id}/${id}.jpg`;
      await idbDo('readwrite', (s) => s.put(input.photo.blob, photoPath));
      const now = Date.now();
      const rec: ReceiptRec = {
        id,
        roomId: room.id,
        authorId: me(),
        no: room.nextNo,
        date: input.date,
        dateSource: input.dateSource,
        memo: input.memo.trim(),
        place: input.place?.trim() || undefined,
        mood: input.mood,
        body: input.body?.trim() || undefined,
        fiveW: input.fiveW,
        photoPath,
        photoW: input.photo.w,
        photoH: input.photo.h,
        createdAt: now,
        updatedAt: now,
        stamps: [],
        replies: [],
        likes: [],
        picks: [],
      };
      const fresh = load(); // 사진 저장을 기다리는 동안 바뀌었을 수 있어 다시 읽는다
      fresh.rooms[room.id].nextNo += 1;
      fresh.receipts[id] = rec;
      fresh.events.push({ kind: 'publish', userId: me(), at: now, sessionId: input.sessionId, receiptId: id }); // R12
      save(fresh);
      return rec;
    },
    async updateReceipt(id, input) {
      failIf('update');
      checkInput(input);
      const db = load();
      const rec = db.receipts[id];
      if (!rec || rec.authorId !== me()) throw new BackendError('forbidden'); // R7: 작성자만
      if (input.photo) {
        await idbDo('readwrite', (s) => s.put(input.photo!.blob, rec.photoPath));
        const old = urlCache.get(rec.photoPath);
        if (old) { URL.revokeObjectURL(old); urlCache.delete(rec.photoPath); }
      }
      const fresh = load();
      const next: ReceiptRec = {
        ...fresh.receipts[id],
        date: input.date,
        dateSource: input.dateSource,
        memo: input.memo.trim(),
        place: input.place?.trim() || undefined,
        mood: input.mood,
        ...(input.body !== undefined ? { body: input.body.trim() || undefined } : {}),
        ...(input.fiveW !== undefined ? { fiveW: input.fiveW } : {}),
        ...(input.photo ? { photoW: input.photo.w, photoH: input.photo.h } : {}),
        updatedAt: Date.now(), // 도장은 그대로 (R7)
      };
      fresh.receipts[id] = next;
      save(fresh);
      return next;
    },
    async deleteReceipt(id) {
      failIf('delete');
      const db = load();
      const rec = db.receipts[id];
      if (!rec || rec.authorId !== me()) throw new BackendError('forbidden');
      // 사진 → 행 순서 (02-plan 2장)
      await idbDo('readwrite', (s) => s.delete(rec.photoPath));
      const fresh = load();
      delete fresh.receipts[id];
      delete fresh.positions[id];
      fresh.reads = fresh.reads.filter((r) => r.receiptId !== id);
      save(fresh);
    },

    async setStamp(receiptId, input) {
      failIf('stamp');
      const db = load();
      const rec = db.receipts[receiptId];
      if (!rec || rec.roomId !== roomOrThrow(db).id) throw new BackendError('forbidden');
      if (rec.authorId === me()) throw new BackendError('forbidden', '내 영수증에는 찍지 않아요'); // 임시 Q12
      if (!SHAPES.includes(input.shape)) throw new BackendError('invalid', '모양');
      if (!isValidText(input.label, LIMITS.stamp)) throw new BackendError('invalid', '도장 문구');
      const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
      const st: StampRec = {
        userId: me(),
        shape: input.shape,
        label: input.label.trim(),
        rot: clamp(input.rot, -20, 20),
        x: clamp(input.x, 0, 100),
        y: clamp(input.y, 0, 100),
      };
      rec.stamps = [...rec.stamps.filter((s) => s.userId !== me()), st];
      save(db);
      return st;
    },
    async removeStamp(receiptId) {
      failIf('stamp');
      const db = load();
      const rec = db.receipts[receiptId];
      if (!rec || rec.roomId !== roomOrThrow(db).id) throw new BackendError('forbidden');
      rec.stamps = rec.stamps.filter((s) => s.userId !== me()); // 상대 도장은 못 지움 (R6)
      save(db);
    },
    async saveBody(receiptId, body, fiveW) {
      failIf('update');
      if (countChars(body) > LIMITS.body) throw new BackendError('invalid', '내용');
      const db = load();
      const rec = db.receipts[receiptId];
      if (!rec || rec.authorId !== me()) throw new BackendError('forbidden');
      rec.body = body.trim() || undefined;
      if (fiveW !== undefined) rec.fiveW = fiveW;
      rec.updatedAt = Date.now();
      save(db);
    },
    async setReply(receiptId, text) {
      failIf('stamp');
      const db = load();
      const rec = db.receipts[receiptId];
      if (!rec || rec.roomId !== roomOrThrow(db).id) throw new BackendError('forbidden');
      if (rec.authorId === me()) throw new BackendError('forbidden', '내 기사 글에는 답글을 달지 않아요');
      if (countChars(text) > LIMITS.reply) throw new BackendError('invalid', '답글');
      rec.replies = rec.replies.filter((r) => r.userId !== me());
      if (text.trim()) rec.replies.push({ userId: me(), text: text.trim(), at: Date.now() });
      save(db);
    },
    async toggleLike(receiptId) {
      const db = load();
      const rec = db.receipts[receiptId];
      if (!rec || rec.roomId !== roomOrThrow(db).id) throw new BackendError('forbidden');
      const on = !likedBy(rec, me());
      rec.likes = on ? [...rec.likes, { userId: me(), at: Date.now() }] : rec.likes.filter((l) => l.userId !== me());
      save(db);
      return on;
    },
    async togglePick(receiptId) {
      const db = load();
      const rec = db.receipts[receiptId];
      if (!rec || rec.roomId !== roomOrThrow(db).id) throw new BackendError('forbidden');
      const on = !rec.picks.some((p) => p.userId === me());
      rec.picks = on ? [...rec.picks, { userId: me(), at: Date.now() }] : rec.picks.filter((p) => p.userId !== me());
      save(db);
      return on;
    },

    async listHomeItems() {
      const db = load();
      return db.homeItems[roomOrThrow(db).id] ?? [];
    },
    async addHomeItem(kind, text) {
      if (!isValidText(text, LIMITS.homeItem)) throw new BackendError('invalid', '항목');
      const db = load();
      const roomId = roomOrThrow(db).id;
      const item: HomeItem = { id: uid(), kind, text: text.trim(), done: false, createdAt: Date.now(), by: me() };
      db.homeItems[roomId] = [...(db.homeItems[roomId] ?? []), item];
      save(db);
      return item;
    },
    async updateHomeItem(id, patch) {
      if (patch.text !== undefined && !isValidText(patch.text, LIMITS.homeItem)) throw new BackendError('invalid', '항목');
      const db = load();
      const roomId = roomOrThrow(db).id;
      db.homeItems[roomId] = (db.homeItems[roomId] ?? []).map((it) =>
        it.id !== id ? it : {
          ...it,
          ...(patch.text !== undefined ? { text: patch.text.trim() } : {}),
          ...(patch.done !== undefined ? { done: patch.done, doneAt: patch.done ? Date.now() : undefined } : {}),
        });
      save(db);
    },
    async deleteHomeItem(id) {
      const db = load();
      const roomId = roomOrThrow(db).id;
      db.homeItems[roomId] = (db.homeItems[roomId] ?? []).filter((it) => it.id !== id);
      save(db);
    },

    async logEvent(kind, extra) {
      const db = load();
      db.events.push({ kind, userId: me(), at: Date.now(), ...extra });
      save(db);
    },

    async deleteRoom(confirm) {
      failIf('roomdel');
      if (confirm !== '삭제') throw new BackendError('invalid', '확인 문구');
      const db = load();
      const room = roomOrThrow(db);
      const recs = Object.values(db.receipts).filter((r) => r.roomId === room.id);
      // ① 사진 먼저 지운다. 실패하면 방은 남겨 두고 다시 시도하게 (02-plan 2장)
      for (const r of recs) {
        await idbDo('readwrite', (s) => s.delete(r.photoPath));
        const u = urlCache.get(r.photoPath);
        if (u) { URL.revokeObjectURL(u); urlCache.delete(r.photoPath); }
      }
      // ② 방과 딸린 것 모두 (DB에서는 cascade)
      const fresh = load();
      const ids = new Set(recs.map((r) => r.id));
      const partners = fresh.members.filter((m) => m.roomId === room.id && m.userId !== me()).map((m) => m.userId);
      fresh.members.filter((m) => m.roomId === room.id && m.userId !== me()).forEach((m) => {
        if (fresh.profiles[m.userId]) fresh.profiles[m.userId].roomDeletedNotice = true; // R13: 상대에게 한 번 안내
      });
      fresh.members = fresh.members.filter((m) => m.roomId !== room.id);
      Object.keys(fresh.invites).forEach((t) => { if (fresh.invites[t].roomId === room.id) delete fresh.invites[t]; });
      ids.forEach((id) => { delete fresh.receipts[id]; delete fresh.positions[id]; });
      fresh.reads = fresh.reads.filter((r) => !ids.has(r.receiptId));
      delete fresh.rooms[room.id];
      delete fresh.homeItems[room.id];
      const v7Photos = wipeRoomV7(fresh, room.id); // v7 기록·하트·답글·1면·할 일
      // v7 (prd 6-5): 상대도 다음에 열면 로그인 화면이다 → 상대의 로그인을 끊는다 (기기 안 흉내: A-kakao → 'uriduri.local.session.A').
      // 방을 지우기 전에 끊는다: 거꾸로면 상대 창이 잠깐 '방 없음' 화면으로 갔다가 로그인이 끊겨 오류가 난다
      for (const id of partners) {
        const [person, provider] = id.split('-');
        const key = `uriduri.local.session.${person}`;
        if (localStorage.getItem(key) === provider) localStorage.removeItem(key);
      }
      save(fresh);
      for (const path of v7Photos) await removeEntryPhoto(path);
    },

    async deleteAccount() {
      failIf('leave');
      // v7 (2026-12-14 사용자 결정): 방이 있어도 설정에서 바로 탈퇴한다. 방 지우기와 같이 방·기록·사진·할 일을 지우고
      // 상대의 로그인도 끊은 뒤 내 계정을 지운다
      if (myRoomId(load())) await this.deleteRoom('삭제');
      const db = load();
      const id = me();
      delete db.profiles[id];
      db.events = db.events.filter((e) => e.userId !== id); // 사용 기록까지 [임시 Q18]
      db.reads = db.reads.filter((r) => r.userId !== id);
      save(db);
      localStorage.removeItem(sessionKey());
      return 'ok';
    },

    async photoBlob(path) {
      const blob = await idbDo<Blob | undefined>('readonly', (s) => s.get(path) as IDBRequest<Blob | undefined>);
      if (!blob) throw new BackendError('no_photo');
      return blob;
    },

    async photoUrl(path) {
      const hit = urlCache.get(path);
      if (hit) return hit;
      const blob = await idbDo<Blob | undefined>('readonly', (s) => s.get(path) as IDBRequest<Blob | undefined>);
      if (!blob) throw new BackendError('no_photo');
      const url = URL.createObjectURL(blob);
      urlCache.set(path, url);
      return url;
    },
  };
}

/** 개발용 흉내 스위치 (DevPersonSwitch): 실패할 동작('publish' 등)과 느린 연결(밀리초) */
export const devSim = {
  fail: (): string | null => localStorage.getItem('uriduri.local.fail'),
  setFail: (op: string | null) => (op ? localStorage.setItem('uriduri.local.fail', op) : localStorage.removeItem('uriduri.local.fail')),
  slow: (): number => Number(localStorage.getItem('uriduri.local.slow')) || 0,
  setSlow: (ms: number) => (ms > 0 ? localStorage.setItem('uriduri.local.slow', String(ms)) : localStorage.removeItem('uriduri.local.slow')),
  /** 지금 사람이 혼자 있는 방의 아직 안 쓴 초대 링크 토큰 (상대로 열어 보기용). 없으면 null */
  myInviteToken: (): string | null => {
    const db = load();
    const me = db.members.find((m) => m.userId.startsWith(`${localPerson()}-`));
    if (!me || db.members.filter((m) => m.roomId === me.roomId).length !== 1) return null;
    const inv = Object.values(db.invites)
      .filter((i) => i.roomId === me.roomId && !i.usedBy && i.revokedAt === undefined)
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    return inv?.token ?? null;
  },
};
