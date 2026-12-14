// 앱 틀 (v7, 2026-12-11): 로그인·방 상태에 따라 갈 화면을 정하고, 주소에 맞는 화면을 그린다.
// - 1차 화면: 홈 · Dear Diary(+새 기록) · 캘린더 · 설정 · 처음 들어오는 길 (prd v7 4장)
// - 1차에 없는 화면(찜 목록, 스티커 다이어리, 기사 글 상세)은 주소·메뉴에서만 뺐다. 코드는 screens/에 그대로 있다.
// - 처음 들어오는 길과 설정은 v7 화면을 만들 때까지 예전 화면을 쓴다 (만드는 순서 4·5번).
import { useCallback, useEffect, useRef, useState } from 'react';
import { InkFilterDefs } from './components/Receipt';
import { Button, Notice } from './components/ui';
import { parseRoute, routePath, routeTitle, type Route } from './lib/route';
import { todayIso } from './lib/dates';
import { backend, onboarded, pendingAnniversary, pendingInvite, type Position, type Profile, type ReceiptRec, type RoomInfo, type User } from './services';
import type { Receipt } from './data';
import { AnniversaryScreen, GenderScreen, InviteScreen, LoginScreen, NicknameScreen, NoRoomScreen, RoomCreatedScreen } from './screens/AuthScreens';
import { SettingsScreen } from './screens/SettingsScreen';
import { DevPersonSwitch } from './components/DevPersonSwitch';
import { IntroScreen, LandingScreen } from './screens/IntroScreens';
import { NavContext, type Nav } from './components/v7/nav';
import { IconButton, PlaceholderScreen } from './components/v7/ui';
import { DiaryScreen } from './screens/v7/DiaryScreen';
import { ComposeScreen } from './screens/v7/ComposeScreen';

export type { Nav };

export type Session = { user: User | null; profile: Profile | null; room: RoomInfo | null };

/** 예전(v6) 화면이 쓰는 모양. v7 화면은 쓰지 않는다 */
export type BoardData = {
  status: 'loading' | 'error' | 'ready';
  receipts: Receipt[];
  records: ReceiptRec[];
  layout: Record<string, Position>;
};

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
  // 로그인했고 방이 있으면 앱을 열면 항상 홈 (공통 8장)
  if (['login', 'intro', 'nickname', 'gender', 'anniversary', 'noroom'].includes(route.name)) return { name: 'news' };
  return null;
}

const V7_SCREENS: Route['name'][] = ['news', 'calendar', 'diaryDay', 'compose'];

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname, todayIso()));
  const [boot, setBoot] = useState(true);
  const [sess, setSess] = useState<Session>({ user: null, profile: null, room: null });

  const navigate: Nav = useCallback((r, opts) => {
    const url = routePath(r);
    if (opts?.replace) window.history.replaceState(null, '', url);
    else if (url !== window.location.pathname) window.history.pushState(null, '', url);
    setRoute(r);
    window.scrollTo(0, 0);
  }, []);

  // 예전 주소(/likes 등)·'/diary'로 들어오면 주소창도 실제 화면 주소로 바꿔 둔다
  useEffect(() => {
    const url = routePath(route);
    if (route.name !== 'notfound' && url !== window.location.pathname) window.history.replaceState(null, '', url + window.location.search);
  }, [route]);

  // 뒤로·앞으로 가기 (C4)
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname, todayIso()));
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

  // 랜딩(로고): 로그인 전 상태로 앱을 처음 열었을 때만. 초대 링크로 들어온 사람은 바로 초대 화면으로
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
  useEffect(() => {
    bootUp();
  }, [bootUp]);

  // 갈 수 없는 화면이면 갈 곳으로 바꾼다
  useEffect(() => {
    if (boot || bootErr) return;
    const to = guard(route, sess);
    if (to) navigate(to, { replace: true });
  }, [boot, bootErr, route, sess, navigate]);

  // 상대가 방에 들어오거나 닉네임을 바꾸면 (다른 창) 사람·방 정보를 다시 읽는다
  useEffect(() => backend.onChange(() => void refreshSession().catch(() => {})), [refreshSession]);
  // 다른 앱에서 돌아올 때
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') void refreshSession().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [refreshSession]);

  // 화면이 바뀌면 탭 제목을 '{화면 이름} - 우리두리'로 바꾸고, 새 화면의 제목(h1)으로 초점을 옮긴다 [03-2.4.2, 03-2.4.3]
  const screenRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const key = routePath(route);
  useEffect(() => {
    document.title = `${routeTitle[route.name]} - 우리두리`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const h1 = screenRef.current?.querySelector<HTMLElement>('h1');
    if (h1) {
      if (!h1.hasAttribute('tabindex')) h1.tabIndex = -1;
      h1.focus({ preventScroll: true });
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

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
  if (splash === 'show') return <LandingScreen onDone={endSplash} />;
  if (boot || guard(route, sess)) return <div className="grain min-h-screen" aria-busy="true" />;

  const me = sess.user?.id ?? '';
  const partner = sess.room?.members.find((m) => m.id !== me);
  const devSwitch = backend.mode === 'local' && ['news', 'calendar', 'login', 'invite', 'settings'].includes(route.name);

  // v7 화면: 가운데 430px 기둥, 높이는 화면 높이 (핸드오프 3장)
  if (V7_SCREENS.includes(route.name) && sess.room && sess.profile && sess.user) {
    const who = { me, meName: sess.profile.nickname, meGender: sess.profile.gender, partner };
    return (
      <NavContext.Provider value={navigate}>
        <div ref={screenRef} key={key} className="relative mx-auto h-dvh max-w-[430px] overflow-hidden bg-paper">
          {route.name === 'news' && (
            <PlaceholderScreen title="The UriDuri Times" tab="home" right={<IconButton icon="gear" label="설정" onClick={() => navigate({ name: 'settings' })} />} />
          )}
          {route.name === 'calendar' && <PlaceholderScreen title="Calendar" tab="calendar" />}
          {route.name === 'diaryDay' && <DiaryScreen date={route.date} who={who} />}
          {route.name === 'compose' && <ComposeScreen date={route.date} />}
        </div>
        {devSwitch && <DevPersonSwitch partnerName={partner?.nickname} place="top" />}
      </NavContext.Provider>
    );
  }

  return (
    <div className="grain min-h-screen">
      <InkFilterDefs />
      <div ref={screenRef} key={key} className="relative z-0 mx-auto min-h-screen max-w-[390px]">
        {route.name === 'login' && <LoginScreen nav={navigate} onSignedIn={refreshSession} />}
        {route.name === 'invite' && <InviteScreen token={route.token} session={sess} nav={navigate} onJoined={async () => void (await refreshSession())} onSignedIn={refreshSession} />}
        {route.name === 'intro' && <IntroScreen nav={navigate} />}
        {route.name === 'nickname' && <NicknameScreen nav={navigate} loggedIn={!!sess.user} onSaved={refreshSession} />}
        {route.name === 'gender' && <GenderScreen nav={navigate} loggedIn={!!sess.user} onSaved={refreshSession} />}
        {route.name === 'anniversary' && <AnniversaryScreen nav={navigate} loggedIn={!!sess.user} />}
        {route.name === 'noroom' && sess.profile && <NoRoomScreen profile={sess.profile} nav={navigate} onCreated={refreshSession} onSignedOut={refreshSession} />}
        {route.name === 'created' && <RoomCreatedScreen nav={navigate} />}
        {route.name === 'settings' && sess.room && sess.profile && sess.user && (
          <SettingsScreen user={sess.user} profile={sess.profile} room={sess.room} records={[]} nav={navigate} onChanged={async () => void (await refreshSession())} />
        )}
        {route.name === 'notfound' && <NotFound onHome={() => navigate({ name: 'news' }, { replace: true })} />}
      </div>
      {devSwitch && <DevPersonSwitch partnerName={partner?.nickname} />}
    </div>
  );
}

/** 없는 주소 */
function NotFound({ onHome }: { onHome: () => void }) {
  return (
    <main className="px-6 pt-20 text-center">
      <h1 className="text-xl font-bold text-balance outline-none">찾을 수 없는 화면이에요</h1>
      <p className="mt-2 text-sm text-fade">주소가 바뀌었을 수 있어요.</p>
      <div className="mt-8">
        <Button onClick={onHome}>홈으로 가기</Button>
      </div>
    </main>
  );
}
