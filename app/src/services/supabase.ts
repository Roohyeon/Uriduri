// 서버 구현 (Supabase, 2026-12-15) — 설계 dev/uriduri/04-server.md, SQL app/supabase/migrations/0001_v7.sql.
// 화면은 local.ts와 똑같은 Backend 모양으로 부른다. 막아야 할 것(남의 방·남의 글)은 서버의 RLS 규칙과 함수가 막는다.
// v7 화면이 부르지 않는 예전(v6) 함수는 'not_in_v7' 오류로 둔다 (04-server.md 1장 목록).
import { isAuthRetryableFetchError, type PostgrestError } from '@supabase/supabase-js';
import { isValidReply, isValidTitle, DIARY_LIMITS } from '../lib/diary';
import { addDays, isIsoDate, type IsoDate } from '../lib/dates';
import { INVITE_TTL_MS } from '../lib/invite';
import { isValidEnd, isValidTimes } from '../lib/calendar';
import { disablePush, notifyPartner } from './push';
import { countChars, isValidText, LIMITS } from '../lib/text';
import { entryPhotoUrl, peekEntryPhotoUrl, putEntryPhoto, removeEntryPhoto, removeEntryPhotos } from './entryPhotos';
import { sb } from './sbClient';
import {
  BackendError,
  type Backend,
  type Entry,
  type Front,
  type FrontProposal,
  type Heart,
  type Invite,
  type PeekResult,
  type Profile,
  type Provider,
  type Reply,
  type RoomInfo,
  type Todo,
  type User,
} from './types';

const TODO_MAX = 30; // prd 6-3 (localV7.ts와 같음)
/** 카카오·구글에 다녀온 뒤 이어서 할 일을 표시해 두는 자리 (services/index.ts loginReturn) */
export const LOGIN_RETURN_KEY = 'uriduri.loginReturn';

// ───────── 행 → 앱 모양 ─────────
const ms = (t: string | null | undefined) => (t ? Date.parse(t) : undefined);
type EntryRow = { id: string; room_id: string; author_id: string; date: string; title: string; body: string | null; photo_path: string; photo_w: number; photo_h: number; created_at: string; updated_at: string };
const toEntry = (r: EntryRow): Entry => ({
  id: r.id,
  roomId: r.room_id,
  authorId: r.author_id,
  date: r.date as IsoDate,
  createdAt: ms(r.created_at)!,
  updatedAt: ms(r.updated_at)!,
  photoPath: r.photo_path,
  photoW: r.photo_w,
  photoH: r.photo_h,
  title: r.title,
  body: r.body ?? undefined,
});
type ReplyRow = { id: string; entry_id: string; author_id: string; text: string; created_at: string; updated_at: string | null };
const toReply = (r: ReplyRow): Reply => ({ id: r.id, entryId: r.entry_id, authorId: r.author_id, text: r.text, at: ms(r.created_at)!, updatedAt: ms(r.updated_at) });
type TodoRow = { id: string; room_id: string; author_id: string; text: string; date: string; end_date?: string | null; start_time?: string | null; end_time?: string | null; shared?: boolean; hidden?: boolean; done: boolean; done_at: string | null; created_at: string };
const toTodo = (r: TodoRow): Todo => ({
  id: r.id,
  roomId: r.room_id,
  authorId: r.author_id,
  text: r.text,
  date: r.date as IsoDate,
  ...(r.end_date ? { endDate: r.end_date as IsoDate } : {}),
  ...(r.start_time && r.end_time ? { startTime: r.start_time.slice(0, 5), endTime: r.end_time.slice(0, 5) } : {}),
  ...(r.shared ? { shared: true } : {}),
  ...(r.hidden ? { hidden: true } : {}),
  done: r.done,
  doneAt: ms(r.done_at),
  createdAt: ms(r.created_at)!,
});

// ───────── 오류 ─────────
// 서버 함수가 raise exception 'has_room' 처럼 던진 말은 그대로 오류 코드로. 연결 문제는 'network'
const KNOWN = new Set(['auth', 'has_room', 'no_room', 'full', 'invalid', 'forbidden', 'not_found', 'own_proposal']);
function fail(e: PostgrestError | { message?: string } | null | undefined): never {
  const msg = e?.message ?? '';
  if (KNOWN.has(msg)) throw new BackendError(msg);
  if ((e as PostgrestError | undefined)?.code === '42501') throw new BackendError('forbidden', msg);
  if (/fetch|network|Failed to/i.test(msg)) throw new BackendError('network', msg);
  throw new BackendError('server', msg || 'server');
}
/** { data, error } 결과에서 data를 꺼내고, 오류면 던진다 */
function ok<T>(res: { data: T; error: PostgrestError | null }): T {
  if (res.error) fail(res.error);
  return res.data;
}
const notInV7 = async (): Promise<never> => {
  throw new BackendError('not_in_v7');
};

export function createSupabaseBackend(): Backend {
  const db = () => sb();

  /** 지금 로그인한 사람 id */
  const uid = async (): Promise<string> => {
    const { data } = await db().auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new BackendError('auth', '로그인이 필요해요');
    return id;
  };
  /** 내 방 id (없으면 'no_room'). 부를 때마다 묻지 않게 기억한다. 방이 바뀌는 일을 하면 잊는다 (2026-12-16) */
  let myRoom: { me: string; id: string } | null = null;
  const roomId = async (): Promise<string> => {
    const me = await uid();
    if (myRoom?.me === me) return myRoom.id;
    const row = ok(await db().from('room_members').select('room_id').eq('user_id', me).maybeSingle());
    if (!row) throw new BackendError('no_room');
    myRoom = { me, id: row.room_id as string };
    return myRoom.id;
  };
  const getEntry = async (id: string): Promise<EntryRow> => {
    const row = ok(await db().from('entries').select('*').eq('id', id).maybeSingle());
    if (!row) throw new BackendError('forbidden');
    return row as EntryRow;
  };
  const checkText = (title: string, body?: string) => {
    if (!isValidTitle(title)) throw new BackendError('invalid', '제목');
    if (body && countChars(body) > DIARY_LIMITS.body) throw new BackendError('invalid', '내용');
  };
  /** 방의 기록 사진 경로 모두 (방 지우기 전에 사진부터 지우려고) */
  const roomPhotoPaths = async (rid: string): Promise<string[]> => {
    const rows = ok(await db().from('entries').select('photo_path').eq('room_id', rid)) as { photo_path: string }[];
    return rows.map((r) => r.photo_path);
  };

  const backend: Backend = {
    mode: 'supabase',

    // ───────── 로그인 ─────────
    async getUser(): Promise<User | null> {
      const { data, error } = await db().auth.getSession();
      // 인터넷이 끊겨 로그인 확인을 못 한 것은 로그아웃이 아니다
      if (error && isAuthRetryableFetchError(error)) throw new BackendError('network', error.message);
      const u = data.session?.user;
      if (!u) return null;
      const provider = (u.app_metadata?.provider === 'google' ? 'google' : 'kakao') as Provider;
      // 상대가 방을 지웠거나 탈퇴하면 서버가 force_logout_at을 적는다. 내 마지막 로그인보다 늦으면 이 기기에서 로그아웃 (04-server.md 4장)
      const prof = ok(await db().from('profiles').select('force_logout_at').eq('id', u.id).maybeSingle()) as { force_logout_at: string | null } | null;
      const kicked = ms(prof?.force_logout_at);
      const signedIn = ms(u.last_sign_in_at) ?? 0;
      if (kicked && kicked > signedIn) {
        await db().auth.signOut({ scope: 'local' });
        return null;
      }
      return { id: u.id, provider };
    },
    async signIn(provider) {
      // 카카오·구글 화면으로 떠난다. 돌아오면 App이 loginReturn을 보고 이어서 한다 (StartScreens afterLogin)
      try { localStorage.setItem(LOGIN_RETURN_KEY, provider); } catch { /* 없어도 로그인은 된다 */ }
      const { error } = await db().auth.signInWithOAuth({ provider, options: { redirectTo: `${window.location.origin}/login` } });
      if (error) {
        try { localStorage.removeItem(LOGIN_RETURN_KEY); } catch { /* 없음 */ }
        fail(error);
      }
      await new Promise<never>(() => {}); // 페이지가 떠날 때까지 기다린다 (버튼은 계속 '도는 중')
    },
    async signOut() {
      await disablePush().catch(() => {}); // 로그아웃한 휴대폰으로는 알림이 가지 않게
      await db().auth.signOut({ scope: 'local' });
      myRoom = null;
    },

    // ───────── 사람 ─────────
    async getProfile(): Promise<Profile | null> {
      const me = await uid();
      const row = ok(await db().from('profiles').select('id, nickname, gender, room_deleted_notice').eq('id', me).maybeSingle()) as
        | { id: string; nickname: string; gender: 'female' | 'male' | null; room_deleted_notice: boolean }
        | null;
      return row ? { id: row.id, nickname: row.nickname, gender: row.gender ?? undefined, roomDeletedNotice: row.room_deleted_notice } : null;
    },
    async saveNickname(nickname) {
      if (!isValidText(nickname, LIMITS.nickname)) throw new BackendError('invalid', '닉네임');
      const me = await uid();
      const nick = nickname.trim();
      const updated = ok(await db().from('profiles').update({ nickname: nick }).eq('id', me).select('id'));
      if (!updated?.length) ok(await db().from('profiles').insert({ id: me, nickname: nick }));
    },
    async saveGender(gender) {
      if (gender !== 'female' && gender !== 'male') throw new BackendError('invalid', '성별');
      const me = await uid();
      const updated = ok(await db().from('profiles').update({ gender }).eq('id', me).select('id'));
      if (!updated?.length) throw new BackendError('invalid', '닉네임 먼저');
    },
    async clearRoomDeletedNotice() {
      const me = await uid();
      ok(await db().from('profiles').update({ room_deleted_notice: false }).eq('id', me));
    },

    // ───────── 방·초대 ─────────
    async getMyRoom(): Promise<RoomInfo | null> {
      const me = await uid();
      const room = ok(await db().rpc('get_my_room')) as RoomInfo | null;
      myRoom = room ? { me, id: room.id } : null;
      return room;
    },
    async createRoom(anniversary) {
      if (!isIsoDate(anniversary)) throw new BackendError('invalid', '사귄 날');
      myRoom = null;
      return ok(await db().rpc('create_room', { anniversary })) as Invite;
    },
    async currentInvite() {
      const rid = await roomId();
      const row = ok(
        await db().from('invites').select('token, created_at').eq('room_id', rid).is('used_by', null).is('revoked_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      ) as { token: string; created_at: string } | null;
      if (!row) return null;
      const made = ms(row.created_at)!;
      if (Date.now() - made >= INVITE_TTL_MS) return null;
      return { token: row.token, expiresAt: made + INVITE_TTL_MS };
    },
    async newInvite() {
      return ok(await db().rpc('new_invite')) as Invite;
    },
    async peekInvite(token) {
      return ok(await db().rpc('peek_invite', { token })) as PeekResult;
    },
    async acceptInvite(token) {
      myRoom = null;
      return ok(await db().rpc('accept_invite', { token })) as PeekResult;
    },
    async switchRoomByInvite(token) {
      // 조건(나 혼자인 내 방 + 쓸 수 있는 링크)을 먼저 보고, 맞을 때만 내 방 사진을 지운 뒤 서버에서 한 번에 옮긴다
      const res = (await backend.peekInvite(token)) as PeekResult;
      if (res.status !== 'other_room' || res.ifFree !== 'ok' || !res.alone) return res;
      await removeEntryPhotos(await roomPhotoPaths(await roomId()));
      const moved = ok(await db().rpc('switch_room_by_invite', { token })) as PeekResult;
      myRoom = null;
      return moved;
    },
    async setAnniversary(date) {
      if (!isIsoDate(date)) throw new BackendError('invalid', '사귄 날');
      const rid = await roomId();
      ok(await db().from('rooms').update({ anniversary: date }).eq('id', rid));
    },
    async markJoinNoticeSeen() {
      /* v7 화면은 쓰지 않는다 (get_my_room이 늘 본 것으로 돌려준다) */
    },

    // ───────── 기록 ─────────
    async listWeek(monday) {
      const rid = await roomId();
      const end = addDays(monday, 6);
      const entries = (ok(await db().from('entries').select('*').eq('room_id', rid).gte('date', monday).lte('date', end)) as EntryRow[]).map(toEntry);
      const ids = entries.map((e) => e.id);
      const none = { data: [], error: null };
      const [hearts, replies, proposals, front] = await Promise.all([
        ids.length ? db().from('hearts').select('entry_id, user_id, created_at').in('entry_id', ids) : none,
        ids.length ? db().from('entry_replies').select('*').in('entry_id', ids) : none,
        ids.length ? db().from('front_proposals').select('entry_id, proposed_by, week, created_at').in('entry_id', ids) : none,
        db().from('fronts').select('week, entry_id, created_at').eq('room_id', rid).eq('week', monday).maybeSingle(),
      ]);
      const f = ok(front) as { week: string; entry_id: string; created_at: string } | null;
      return {
        entries,
        hearts: (ok(hearts) as { entry_id: string; user_id: string; created_at: string }[]).map((h): Heart => ({ entryId: h.entry_id, userId: h.user_id, at: ms(h.created_at)! })),
        replies: (ok(replies) as ReplyRow[]).map(toReply),
        proposals: (ok(proposals) as { entry_id: string; proposed_by: string; week: string; created_at: string }[]).map(
          (p): FrontProposal => ({ entryId: p.entry_id, proposedBy: p.proposed_by, week: p.week as IsoDate, at: ms(p.created_at)! }),
        ),
        front: f ? { week: f.week as IsoDate, entryId: f.entry_id, at: ms(f.created_at)! } : null,
      };
    },
    async listEntries(from, to) {
      const rid = await roomId();
      return (ok(await db().from('entries').select('*').eq('room_id', rid).gte('date', from).lte('date', to)) as EntryRow[]).map(toEntry);
    },
    async addEntry(input) {
      checkText(input.title, input.body);
      if (!isIsoDate(input.date)) throw new BackendError('invalid', '날짜');
      const [me, rid] = await Promise.all([uid(), roomId()]);
      const id = crypto.randomUUID();
      const photoPath = `${rid}/${id}.jpg`;
      try {
        await putEntryPhoto(photoPath, input.photo.blob, input.onProgress);
      } catch (e) {
        throw new BackendError('network', String(e));
      }
      const res = await db()
        .from('entries')
        .insert({ id, room_id: rid, author_id: me, date: input.date, title: input.title.trim(), body: input.body?.trim() || null, photo_path: photoPath, photo_w: input.photo.w, photo_h: input.photo.h })
        .select('*')
        .single();
      if (res.error) {
        await removeEntryPhoto(photoPath).catch(() => {}); // 기록이 안 생겼으면 올린 사진도 치운다
        fail(res.error);
      }
      notifyPartner('entry', id);
      return toEntry(res.data as EntryRow);
    },
    async updateEntry(id, patch) {
      checkText(patch.title, patch.body);
      const me = await uid();
      const e = await getEntry(id);
      if (e.author_id !== me) throw new BackendError('forbidden', '내 기록만');
      if (patch.photo) {
        try {
          await putEntryPhoto(e.photo_path, patch.photo.blob);
        } catch (err) {
          throw new BackendError('network', String(err));
        }
      }
      const row = ok(
        await db()
          .from('entries')
          .update({
            title: patch.title.trim(),
            body: patch.body?.trim() || null,
            ...(patch.photo ? { photo_w: patch.photo.w, photo_h: patch.photo.h } : {}),
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
          .select('*')
          .single(),
      );
      return toEntry(row as EntryRow);
    },
    async deleteEntry(id) {
      const me = await uid();
      const e = await getEntry(id);
      if (e.author_id !== me) throw new BackendError('forbidden', '내 기록만');
      try {
        await removeEntryPhoto(e.photo_path); // 사진 먼저 (04-server.md 4장)
      } catch (err) {
        throw new BackendError('network', String(err));
      }
      ok(await db().from('entries').delete().eq('id', id)); // 하트·답글·1면 제안·1면은 서버에서 같이
    },
    async toggleHeart(entryId) {
      const me = await uid();
      const e = await getEntry(entryId);
      const had = ok(await db().from('hearts').select('entry_id').eq('entry_id', entryId).eq('user_id', me));
      if (had?.length) {
        ok(await db().from('hearts').delete().eq('entry_id', entryId).eq('user_id', me));
        return false;
      }
      ok(await db().from('hearts').insert({ entry_id: entryId, room_id: e.room_id, user_id: me }));
      notifyPartner('heart', entryId);
      return true;
    },
    async addReply(entryId, text) {
      if (!isValidReply(text)) throw new BackendError('invalid', '답글');
      const me = await uid();
      const e = await getEntry(entryId);
      const row = ok(await db().from('entry_replies').insert({ entry_id: entryId, room_id: e.room_id, author_id: me, text: text.trim() }).select('*').single());
      notifyPartner('reply', (row as ReplyRow).id);
      return toReply(row as ReplyRow);
    },
    async updateReply(id, text) {
      if (!isValidReply(text)) throw new BackendError('invalid', '답글');
      const me = await uid();
      const rows = ok(await db().from('entry_replies').update({ text: text.trim(), updated_at: new Date().toISOString() }).eq('id', id).eq('author_id', me).select('id'));
      if (!rows?.length) throw new BackendError('forbidden', '내 답글만');
    },
    async deleteReply(id) {
      const me = await uid();
      const rows = ok(await db().from('entry_replies').delete().eq('id', id).eq('author_id', me).select('id'));
      if (!rows?.length) throw new BackendError('forbidden', '내 답글만');
    },
    async proposeFront(entryId) {
      ok(await db().rpc('propose_front', { entry_id: entryId }));
      notifyPartner('front_ask', entryId);
    },
    async answerFront(entryId, yes) {
      ok(await db().rpc('answer_front', { entry_id: entryId, yes }));
      if (yes) notifyPartner('front_ok', entryId);
    },
    async getFront(monday): Promise<Front | null> {
      const rid = await roomId();
      const f = ok(await db().from('fronts').select('week, entry_id, created_at').eq('room_id', rid).eq('week', monday).maybeSingle()) as
        | { week: string; entry_id: string; created_at: string }
        | null;
      return f ? { week: f.week as IsoDate, entryId: f.entry_id, at: ms(f.created_at)! } : null;
    },
    entryPhotoUrl,
    peekEntryPhotoUrl,

    onChange(cb) {
      // 상대가 바꾸면 Realtime으로 알림이 온다 (서버 규칙이 우리 방 것만 보낸다). 여러 개가 한꺼번에 와도 한 번만 다시 읽는다
      let timer: ReturnType<typeof setTimeout> | undefined;
      const ping = () => {
        clearTimeout(timer);
        timer = setTimeout(cb, 150);
      };
      const ch = db().channel(`room-changes-${crypto.randomUUID()}`);
      for (const table of ['rooms', 'room_members', 'entries', 'hearts', 'entry_replies', 'front_proposals', 'fronts', 'todos', 'profiles']) {
        ch.on('postgres_changes', { event: '*', schema: 'public', table }, ping);
      }
      ch.subscribe();
      return () => {
        clearTimeout(timer);
        void db().removeChannel(ch);
      };
    },

    // ───────── 할 일 ─────────
    async listTodos() {
      const rid = await roomId();
      return (ok(await db().from('todos').select('*').eq('room_id', rid)) as TodoRow[]).map(toTodo);
    },
    async addTodo(text, date, more) {
      if (!isValidText(text, TODO_MAX)) throw new BackendError('invalid', '할 일');
      if (!isIsoDate(date)) throw new BackendError('invalid', '날짜');
      if (more?.endDate && (!isIsoDate(more.endDate) || !isValidEnd(date, more.endDate))) throw new BackendError('invalid', '끝나는 날');
      if (!isValidTimes(date, more?.endDate, more?.startTime, more?.endTime)) throw new BackendError('invalid', '시간');
      const [me, rid] = await Promise.all([uid(), roomId()]);
      const row = ok(
        await db()
          .from('todos')
          .insert({ room_id: rid, author_id: me, text: text.trim(), date, ...(more?.endDate ? { end_date: more.endDate } : {}), ...(more?.startTime && more.endTime ? { start_time: more.startTime, end_time: more.endTime } : {}), ...(more?.shared ? { shared: true } : {}), ...(more?.hidden ? { hidden: true } : {}) })
          .select('*')
          .single(),
      );
      if (!more?.hidden) notifyPartner('todo', (row as TodoRow).id); // 숨긴 일은 상대에게 알리지 않는다
      return toTodo(row as TodoRow);
    },
    async updateTodo(id, patch) {
      if (patch.text !== undefined && !isValidText(patch.text, TODO_MAX)) throw new BackendError('invalid', '할 일');
      if (patch.date !== undefined && !isIsoDate(patch.date)) throw new BackendError('invalid', '날짜');
      if (patch.endDate && !isIsoDate(patch.endDate)) throw new BackendError('invalid', '끝나는 날');
      const rows = ok(
        await db()
          .from('todos')
          .update({
            ...(patch.text !== undefined ? { text: patch.text.trim() } : {}),
            ...(patch.date !== undefined ? { date: patch.date } : {}),
            ...(patch.done !== undefined ? { done: patch.done, done_at: patch.done ? new Date().toISOString() : null } : {}),
            ...(patch.endDate !== undefined ? { end_date: patch.endDate || null } : {}),
            ...(patch.startTime !== undefined ? { start_time: patch.startTime || null } : {}),
            ...(patch.endTime !== undefined ? { end_time: patch.endTime || null } : {}),
            ...(patch.shared !== undefined ? { shared: patch.shared } : {}),
            ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
          })
          .eq('id', id)
          .select('id'),
      );
      // 누가 고칠 수 있는지는 서버 규칙이 정한다(적은 사람, 또는 공통이면 둘 다). 못 고치면 바뀐 줄이 없다
      if (!rows?.length) throw new BackendError('forbidden', '적은 사람만');
    },
    async deleteTodo(id) {
      const rows = ok(await db().from('todos').delete().eq('id', id).select('id'));
      if (!rows?.length) throw new BackendError('forbidden', '적은 사람만');
    },

    // ───────── 방 지우기 · 탈퇴 ─────────
    async deleteRoom(confirm) {
      if (confirm !== '삭제') throw new BackendError('invalid', '확인 문구');
      const rid = await roomId();
      // ① 사진 먼저. 실패하면 방은 그대로라 다시 하면 된다 ② 방과 딸린 것을 서버에서 한 번에 (상대 로그인 끊기 표시 포함)
      try {
        await removeEntryPhotos(await roomPhotoPaths(rid));
      } catch (e) {
        throw new BackendError('network', String(e));
      }
      ok(await db().rpc('delete_room', { confirm })); // 로그아웃은 화면이 이어서 한다 (local.ts와 같음)
    },
    async deleteAccount() {
      // 방이 있으면 방 지우기와 같이 지운 뒤(상대도 로그인 화면) 내 계정을 지운다 (2026-12-14 결정)
      const me = await uid();
      const mine = ok(await db().from('room_members').select('room_id').eq('user_id', me).maybeSingle());
      if (mine) {
        await removeEntryPhotos(await roomPhotoPaths(mine.room_id as string)).catch((e) => {
          throw new BackendError('network', String(e));
        });
        ok(await db().rpc('delete_room', { confirm: '삭제' }));
      }
      ok(await db().rpc('delete_me'));
      await db().auth.signOut({ scope: 'local' });
      return 'ok';
    },

    // ───────── 예전(v6) 함수: v7 화면은 부르지 않는다 ─────────
    listReceipts: notInV7,
    listReads: notInV7,
    markRead: notInV7,
    listPositions: notInV7,
    savePosition: notInV7,
    publishReceipt: notInV7,
    updateReceipt: notInV7,
    deleteReceipt: notInV7,
    setStamp: notInV7,
    removeStamp: notInV7,
    saveBody: notInV7,
    setReply: notInV7,
    toggleLike: notInV7,
    togglePick: notInV7,
    listHomeItems: notInV7,
    addHomeItem: notInV7,
    updateHomeItem: notInV7,
    deleteHomeItem: notInV7,
    async logEvent() {
      /* 사용 기록은 서버에 두지 않는다 — 화면을 막지 않게 조용히 끝낸다 */
    },
    photoUrl: notInV7,
    photoBlob: notInV7,
  };
  return backend;
}
