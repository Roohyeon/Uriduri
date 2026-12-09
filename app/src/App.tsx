import { useCallback, useEffect, useRef, useState } from 'react';
import { InkFilterDefs } from './components/Receipt';
import { Button, Notice, useToast } from './components/ui';
import { iGa } from './components/diary/DayArticle';
import { partnerActivity } from './lib/live';
import { parseRoute, routePath, routeTitle, type Route } from './lib/route';
import { dday, fmtDate } from './lib/dates';
import { isNew, sortReceipts } from './lib/board';
import {
  backend,
  onboarded,
  pendingAnniversary,
  pendingInvite,
  type Position,
  type Profile,
  type ReceiptRec,
  type RoomInfo,
  type User,
} from './services';
import type { Receipt } from './data';
import { AnniversaryScreen, GenderScreen, InviteScreen, LoginScreen, NicknameScreen, NoRoomScreen, RoomCreatedScreen } from './screens/AuthScreens';
import { DetailScreen } from './screens/DetailScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { NewsScreen } from './screens/NewsScreen';
import { DiaryDayScreen } from './screens/DiaryDayScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { LikesScreen } from './screens/LikesScreen';
import { NotebookScreen } from './screens/NotebookScreen';
import { DevPersonSwitch } from './components/DevPersonSwitch';
import { IntroScreen, LandingScreen } from './screens/IntroScreens';

export type Nav = (r: Route, opts?: { replace?: boolean }) => void;

export type Session = { user: User | null; profile: Profile | null; room: RoomInfo | null };

export type BoardData = {
  status: 'loading' | 'error' | 'ready';
  receipts: Receipt[];
  records: ReceiptRec[];
  layout: Record<string, Position>;
};

/** 저장된 기사 글 → 화면용 기사 글 */
function toView(rec: ReceiptRec, s: Session, reads: Set<string>, src?: string): Receipt {
  const member = (id: string) => s.room?.members.find((m) => m.id === id);
  const nick = (id: string) => member(id)?.nickname ?? '알 수 없음';
  const author = nick(rec.authorId);
  return {
    id: rec.id,
    no: String(rec.no).padStart(4, '0'),
    date: rec.date,
    place: rec.place,
    memo: rec.memo,
    mood: rec.mood,
    author,
    authorId: rec.authorId,
    dplus: s.room ? dday(s.room.anniversary, rec.date) : 1,
    // 대체 텍스트: 누가 언제 찍은 사진인지 [03-1.1.1, B15]
    photo: { from: '#e6e7e9', to: '#c9cacd', label: `${author}의 ${fmtDate(rec.date)} 데이트 사진`, emoji: '', src },
    stamps: rec.stamps.map((st) => ({ by: st.userId, byName: nick(st.userId), shape: st.shape, label: st.label, rot: st.rot, x: st.x, y: st.y })),
    isNew: isNew({ id: rec.id, authorId: rec.authorId }, s.user?.id ?? '', reads),
    createdAt: rec.createdAt,
    authorGender: member(rec.authorId)?.gender,
    body: rec.body,
    fiveW: rec.fiveW,
    replies: rec.replies.map((r) => ({ by: r.userId, byName: nick(r.userId), gender: member(r.userId)?.gender, text: r.text, at: r.at })),
    likes: rec.likes,
    picks: rec.picks,
  };
}

/** 로그인·프로필·방 상태에 따라 갈 수 있는 화면을 정한다 (R1~R3 흐름) */
function guard(route: Route, s: Session): Route | null {
  // 로그인 전 순서 (2026-11-18): 스플래시 → 소개 4장 → 닉네임 → 사귄 날 → 로그인
  // 이 기기에서 소개를 본 사람은 스플래시 → 바로 로그인
  if (!s.user) {
    if (route.name === 'invite' && !onboarded.get()) {
      pendingInvite.set(route.token); // 소개·닉네임을 마치고 초대 화면으로 돌아온다
      return { name: 'intro' };
    }
    const open = ['login', 'invite', 'intro', 'nickname', 'gender', 'anniversary'].includes(route.name);
    return open ? null : { name: onboarded.get() ? 'login' : 'intro' };
  }
  if (!s.profile) return route.name === 'nickname' ? null : { name: 'nickname' };
  // 닉네임 다음은 성별 — 꼭 골라야 한다 (2026-12-03). 예전에 가입한 사람도 한 번 고른다
  if (!s.profile.gender) return ['nickname', 'gender'].includes(route.name) ? null : { name: 'gender' };
  if (!s.room) {
    if (['anniversary', 'noroom', 'invite'].includes(route.name)) return null;
    const token = pendingInvite.get();
    if (token) return { name: 'invite', token };
    // 상대가 방을 지웠으면 안내가 있는 방 만들기 화면으로 (R13)
    return { name: pendingAnniversary.get() || s.profile.roomDeletedNotice ? 'noroom' : 'anniversary' };
  }
  if (['login', 'intro', 'nickname', 'gender', 'anniversary', 'noroom'].includes(route.name)) return { name: 'news' };
  return null;
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [boot, setBoot] = useState(true);
  const [sess, setSess] = useState<Session>({ user: null, profile: null, room: null });
  const [board, setBoard] = useState<BoardData>({ status: 'loading', receipts: [], records: [], layout: {} });
  const readsRef = useRef<Set<string>>(new Set());

  const navigate: Nav = useCallback((r, opts) => {
    const url = routePath(r);
    if (opts?.replace) window.history.replaceState(null, '', url);
    else if (url !== window.location.pathname) window.history.pushState(null, '', url);
    setRoute(r);
    window.scrollTo(0, 0);
  }, []);

  // 뒤로·앞으로 가기 (C4)
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshSession = useCallback(async (): Promise<Session> => {
    const user = await backend.getUser();
    const profile = user ? await backend.getProfile() : null;
    // 방을 못 불러온 것(연결 문제)을 "방 없음"으로 착각하지 않게, 실패는 그대로 던진다
    const room: RoomInfo | null = profile ? await backend.getMyRoom() : null;
    const next = { user, profile, room };
    setSess(next);
    return next;
  }, []);

  // 랜딩페이지(로고): 로그인 전 상태로 앱을 처음 열었을 때만 (기획서 6-10). 로그아웃 뒤에는 다시 안 나온다
  // 초대 링크로 들어온 사람은 랜딩 대신 바로 초대 화면으로
  const [splash, setSplash] = useState<'wait' | 'show' | 'done'>('wait');
  const endSplash = useCallback(() => setSplash('done'), []);

  const [bootErr, setBootErr] = useState(false);
  const bootUp = useCallback(() => {
    setBoot(true);
    refreshSession()
      .then((s) => {
        setBootErr(false);
        setSplash((v) => (v === 'wait' ? (s.user || parseRoute(window.location.pathname).name === 'invite' ? 'done' : 'show') : v));
      })
      .catch(() => setBootErr(true))
      .finally(() => setBoot(false));
  }, [refreshSession]);
  useEffect(() => { bootUp(); }, [bootUp]);

  // 갈 수 없는 화면이면 갈 곳으로 바꾼다
  useEffect(() => {
    if (boot || bootErr) return;
    const to = guard(route, sess);
    if (to) navigate(to, { replace: true });
  }, [boot, bootErr, route, sess, navigate]);

  // 보드 불러오기 — 방을 열 때, 다른 앱에서 돌아올 때, 당길 때 (D24)
  const loadBoard = useCallback(async (s: Session = sess) => {
    if (!s.room) return;
    try {
      const [records, reads, layout] = await Promise.all([backend.listReceipts(), backend.listReads(), backend.listPositions()]);
      readsRef.current = new Set(reads);
      const sorted = sortReceipts(records);
      const views = await Promise.all(
        sorted.map(async (rec) => {
          const src = await backend.photoUrl(rec.photoPath).catch(() => undefined);
          return toView(rec, s, readsRef.current, src);
        }),
      );
      setBoard({ status: 'ready', receipts: views, records: sorted, layout });
    } catch {
      setBoard((b) => ({ ...b, status: 'error' }));
    }
  }, [sess]);

  const reloadAll = useCallback(async () => {
    try {
      const s = await refreshSession();
      await loadBoard(s);
    } catch {
      setBoard((b) => ({ ...b, status: 'error' })); // 지금 보던 방은 그대로 두고 오류만 알림
    }
  }, [refreshSession, loadBoard]);

  const roomId = sess.room?.id;
  useEffect(() => {
    if (!roomId) return;
    setBoard((b) => ({ ...b, status: b.records.length ? b.status : 'loading' }));
    void loadBoard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible' && sess.room) void reloadAll(); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [sess.room, reloadAll]);

  // 실시간 반영 (2026-12-09 사용자 요청, 로컬 모드): 같은 브라우저의 다른 창(상대)이 저장하면 바로 다시 불러오고,
  // 상대가 새로 남긴 답글·대표 지정은 아래 안내로 알린다. 서버를 붙이면 실시간 구독으로 바꾼다
  const [liveToast, showLive] = useToast(5000);
  const liveRef = useRef({ me: '', partnerId: '', partnerName: '', reloadAll });
  useEffect(() => {
    if (backend.mode !== 'local') return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'uriduri.local.db' || !e.newValue) return;
      const { me, partnerId, partnerName, reloadAll: reload } = liveRef.current;
      void reload();
      if (!me || !partnerId) return;
      try {
        const before = e.oldValue ? JSON.parse(e.oldValue).receipts ?? {} : {};
        const after = JSON.parse(e.newValue).receipts ?? {};
        const msgs = partnerActivity(before, after, partnerId, partnerName, iGa);
        if (msgs.length) showLive(msgs[msgs.length - 1]);
      } catch { /* 알림만 건너뛴다 */ }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [showLive]);

  // 화면이 바뀌면 탭 제목을 바꾸고, 새 화면의 제목(h1)으로 초점을 옮긴다 [03-2.4.2, 03-2.4.3]
  const screenRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const key = routePath(route);
  useEffect(() => {
    document.title = `${routeTitle[route.name]} - 우리두리`;
    if (firstRender.current) { firstRender.current = false; return; }
    const h1 = screenRef.current?.querySelector<HTMLElement>('h1');
    if (h1) { if (!h1.hasAttribute('tabindex')) h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // ───── 보드 동작 ─────
  const openReceipt = (r: Receipt) => {
    if (r.isNew) {
      readsRef.current.add(r.id); // D26: 눌러야 NEW가 사라짐
      setBoard((b) => ({ ...b, receipts: b.receipts.map((x) => (x.id === r.id ? { ...x, isNew: false } : x)) }));
      void backend.markRead(r.id);
    }
    navigate({ name: 'detail', id: r.id });
  };

  const me = sess.user?.id ?? '';
  const partner = sess.room?.members.find((m) => m.id !== me);
  liveRef.current = { me, partnerId: partner?.id ?? '', partnerName: partner?.nickname ?? '상대', reloadAll };
  const detailId = route.name === 'detail' || route.name === 'edit' ? route.id : undefined;
  const detail = detailId ? board.receipts.find((r) => r.id === detailId) : undefined;
  const detailRec = detailId ? board.records.find((r) => r.id === detailId) : undefined;

  if (bootErr && !boot) {
    return (
      <div className="grain min-h-screen">
        <main className="mx-auto max-w-[390px] space-y-4 px-6 pt-20">
          <h1 className="text-xl font-bold outline-none">불러오지 못했어요</h1>
          <Notice tone="error">인터넷 연결을 확인하고 다시 시도해 주세요.</Notice>
          <Button onClick={bootUp}>다시 시도하기</Button>
        </main>
      </div>
    );
  }
  if (splash === 'show') {
    return <LandingScreen onDone={endSplash} />;
  }
  if (boot || guard(route, sess)) {
    return <div className="grain min-h-screen" aria-busy="true" />;
  }
  const boardLoading = board.status === 'loading' && !board.records.length;

  return (
    <div className="grain min-h-screen">
      <InkFilterDefs />
      <div ref={screenRef} key={key} className="relative z-0 mx-auto min-h-screen max-w-[390px]">
        {route.name === 'login' && <LoginScreen nav={navigate} onSignedIn={refreshSession} />}
        {route.name === 'invite' && <InviteScreen token={route.token} session={sess} nav={navigate} onJoined={reloadAll} onSignedIn={refreshSession} />}
        {route.name === 'intro' && <IntroScreen nav={navigate} />}
        {route.name === 'nickname' && <NicknameScreen nav={navigate} loggedIn={!!sess.user} onSaved={refreshSession} />}
        {route.name === 'gender' && <GenderScreen nav={navigate} loggedIn={!!sess.user} onSaved={refreshSession} />}
        {route.name === 'anniversary' && <AnniversaryScreen nav={navigate} loggedIn={!!sess.user} />}
        {route.name === 'noroom' && sess.profile && <NoRoomScreen profile={sess.profile} nav={navigate} onCreated={refreshSession} onSignedOut={refreshSession} />}
        {route.name === 'created' && <RoomCreatedScreen nav={navigate} />}
        {/* 하단 메뉴 세 칸: 캘린더 · 신문(홈) · 쓰기 (기획서 6-1, 2026-12-03) */}
        {route.name === 'news' && sess.room && <NewsScreen session={sess} board={board} nav={navigate} onOpen={openReceipt} onRefresh={reloadAll} />}
        {route.name === 'calendar' && sess.room && <CalendarScreen session={sess} board={board} nav={navigate} />}
        {route.name === 'diaryDay' && sess.room && <DiaryDayScreen session={sess} board={board} nav={navigate} onOpen={openReceipt} onPublished={async () => { await loadBoard(); }} date={route.date} />}
        {route.name === 'likes' && sess.room && <LikesScreen session={sess} board={board} nav={navigate} onOpen={openReceipt} />}
        {route.name === 'notebook' && sess.room && <NotebookScreen session={sess} board={board} nav={navigate} />}
        {(route.name === 'detail' || route.name === 'edit') && detail && detailRec && (route.name === 'detail' || detailRec.authorId === me) && (
          <DetailScreen
            receipt={detail}
            rec={detailRec}
            me={me}
            meName={sess.profile?.nickname ?? ''}
            partner={partner}
            editing={route.name === 'edit'}
            nav={navigate}
            onChanged={loadBoard}
            onDeleted={async () => { await loadBoard(); navigate({ name: 'news' }, { replace: true }); }}
          />
        )}
        {route.name === 'settings' && sess.room && sess.profile && sess.user && (
          <SettingsScreen user={sess.user} profile={sess.profile} room={sess.room} records={board.records} nav={navigate} onChanged={reloadAll} />
        )}
        {(route.name === 'detail' || route.name === 'edit') && !detail && boardLoading && <div aria-busy="true" />}
        {(route.name === 'notfound' ||
          ((route.name === 'detail' || route.name === 'edit') && !boardLoading && (!detail || (route.name === 'edit' && detailRec?.authorId !== me)))) && (
          <NotFound onHome={() => navigate({ name: 'news' }, { replace: true })} />
        )}
      </div>
      {liveToast}
      {/* 입력칸을 가리지 않게 보드·로그인·설정에서만 */}
      {backend.mode === 'local' && ['news', 'login', 'invite', 'settings'].includes(route.name) && <DevPersonSwitch partnerName={partner?.nickname} />}
    </div>
  );
}

/** 없는 주소·지워진 기사 글 */
function NotFound({ onHome }: { onHome: () => void }) {
  return (
    <main className="px-6 pt-20 text-center">
      <h1 className="text-xl font-bold text-balance outline-none">찾을 수 없는 화면이에요</h1>
      <p className="mt-2 text-sm text-fade">주소가 바뀌었거나 지워진 기사 글일 수 있어요.</p>
      <div className="mt-8"><Button onClick={onHome}>홈으로 가기</Button></div>
    </main>
  );
}

