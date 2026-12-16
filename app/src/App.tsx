// 앱 틀 (v7, 2026-12-11): 로그인·방 상태에 따라 갈 화면을 정하고, 주소에 맞는 화면을 그린다.
// - 1차 화면: 홈 · Dear Diary(+새 기록) · 캘린더 · 설정 · 처음 들어오는 길 (prd v7 4장)
// - 1차에 없는 화면(찜 목록, 스티커 다이어리, 기사 글 상세)은 주소·메뉴에서만 뺐다. 코드는 screens/에 그대로 있다.
// - 처음 들어오는 길도 v7 (2026-12-14, 만드는 순서 5번). 예전 screens/AuthScreens.tsx·IntroScreens.tsx는 그대로 두고 라우트에서만 뺐다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { InkFilterDefs } from './components/Receipt';
import { Button, Notice } from './components/ui';
import { parseRoute, routePath, routeTitle, type Route } from './lib/route';
import { todayIso } from './lib/dates';
import { firstDay, lastDay, monthOf } from './lib/calendar';
import { backend, lastProvider, lastSession, peekView, putView, loginFailed, loginReturn, pendingInvite, pendingStep, type Position, type Profile, type ReceiptRec, type RoomInfo, type User } from './services';
import type { Receipt } from './data';
import { DevPersonSwitch } from './components/DevPersonSwitch';
import { resumeStep } from './lib/start';
import { afterLogin, GenderStep, InviteScreen, LandingScreen, LoginStep, NicknameStep, OnboardingScreen, RoomCreatedScreen, SinceStep } from './screens/v7/StartScreens';
import { NavContext, type Nav } from './components/v7/nav';
import { HomeScreen } from './screens/v7/HomeScreen';
import { CalendarScreen } from './screens/v7/CalendarScreen';
import { DiaryScreen } from './screens/v7/DiaryScreen';
import { ComposeScreen } from './screens/v7/ComposeScreen';
import { SettingsScreen } from './screens/v7/SettingsScreen';

export type { Nav };

export type Session = { user: User | null; profile: Profile | null; room: RoomInfo | null };

/** 예전(v6) 화면이 쓰는 모양. v7 화면은 쓰지 않는다 */
export type BoardData = {
  status: 'loading' | 'error' | 'ready';
  receipts: Receipt[];
  records: ReceiptRec[];
  layout: Record<string, Position>;
};

/** 로그인·프로필·방 상태에 따라 갈 수 있는 화면을 정한다 (v7 처음 들어오는 길, 2026-12-14) */
function guard(route: Route, s: Session): Route | null {
  // 로그인 전: 랜딩 → 온보딩 → 닉네임 → 성별 → 사귄 날 → 로그인. 로그인은 맨 끝
  if (!s.user) {
    const invited = !!pendingInvite.get();
    if (['login', 'invite', 'intro', 'nickname', 'gender'].includes(route.name)) return null;
    if (route.name === 'anniversary') return invited ? { name: 'login' } : null; // 초대받은 사람은 사귄 날을 묻지 않는다
    // 앱을 다시 열면 멈춘 단계부터. 없으면 전에 로그인한 적이 있으면 로그인, 아니면 온보딩
    return { name: resumeStep(pendingStep.get(), !!lastProvider()) };
  }
  if (!s.profile) return route.name === 'nickname' ? null : { name: 'nickname' };
  if (!s.profile.gender) return ['nickname', 'gender'].includes(route.name) ? null : { name: 'gender' };
  if (route.name === 'invite') return null; // 링크 확인·못 쓰는 링크 창은 초대 화면이 한다
  if (!s.room) {
    const token = pendingInvite.get();
    if (token) return { name: 'invite', token };
    // 방이 없으면(방을 지웠거나 상대가 지운 뒤 다시 로그인) 처음처럼 사귄 날 → 새 방 (prd 6-5)
    return route.name === 'anniversary' ? null : { name: 'anniversary' };
  }
  if (route.name === 'created') return null;
  // 로그인했고 방이 있으면 앱을 열면 항상 홈 (공통 8장)
  if (['login', 'intro', 'nickname', 'gender', 'anniversary', 'noroom'].includes(route.name)) return { name: 'news' };
  return null;
}

const V7_SCREENS: Route['name'][] = ['news', 'calendar', 'diaryDay', 'compose', 'settings'];
const START_SCREENS: Route['name'][] = ['intro', 'nickname', 'gender', 'anniversary', 'login', 'invite', 'created'];

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname, todayIso()));
  // 지난번에 쓰던 사람이면 그 정보로 바로 열고, 확인은 뒤에서 한다 (2026-12-16 처음 로딩). 로그인하고 돌아온 때·초대 링크는 예전처럼 확인부터
  const [quick] = useState<Session | null>(() => {
    if (loginReturn.waiting() || parseRoute(window.location.pathname).name === 'invite') return null;
    const s = lastSession.get();
    if (!s) return null;
    lastSession.set(s);
    return s;
  });
  const [boot, setBoot] = useState(!quick);
  const [sess, setSessRaw] = useState<Session>(quick ?? { user: null, profile: null, room: null });
  // 달라진 게 없으면 화면을 다시 그리지 않는다
  const setSess = useCallback((next: Session) => setSessRaw((o) => (JSON.stringify(o) === JSON.stringify(next) ? o : next)), []);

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

  const loadSession = useCallback(async (): Promise<Session> => {
    const user = await backend.getUser();
    // 방을 못 불러온 것(연결 문제)을 "방 없음"으로 착각하지 않게, 실패는 그대로 던진다. 둘은 같이 묻는다
    const [profile, myRoom] = user ? await Promise.all([backend.getProfile(), backend.getMyRoom()]) : [null, null];
    const next: Session = { user, profile, room: profile ? myRoom : null };
    lastSession.set(next);
    return next;
  }, []);
  const refreshSession = useCallback(async (): Promise<Session> => {
    const next = await loadSession();
    setSess(next);
    return next;
  }, [loadSession, setSess]);
  /** 사람·방 정보를 다시 읽고 그 화면으로. 둘을 한 번에 바꿔 중간에 다른 화면으로 튀지 않게 한다 (처음 들어오는 길) */
  const enter = useCallback(
    async (to: Route) => {
      const next = await loadSession();
      setSess(next);
      navigate(to, { replace: true });
    },
    [loadSession, navigate, setSess],
  );

  // 랜딩(로고): 로그인 전 상태로 앱을 처음 열었을 때만. 초대 링크로 들어온 사람은 바로 초대 화면으로
  const [splash, setSplash] = useState<'wait' | 'show' | 'done'>(quick ? 'done' : 'wait');
  const endSplash = useCallback(() => setSplash('done'), []);

  const [bootErr, setBootErr] = useState(false);
  const bootUp = useCallback(() => {
    if (!quick) setBoot(true);
    refreshSession()
      .then(async (s) => {
        // 서버 모드: 카카오·구글에서 돌아왔으면 로그인 직후 할 일(닉네임 저장·방 만들기)을 마치고 그 화면으로 (2026-12-15).
        // 끝날 때까지 boot를 켜 두어 중간에 닉네임 단계로 튀지 않게 한다
        const back = loginReturn.take();
        if (back && s.user) {
          const to = await afterLogin(back);
          s = await loadSession();
          setSess(s);
          navigate(to, { replace: true });
        } else if (back) loginFailed.set();
        setBootErr(false);
        setSplash((v) => (v === 'wait' ? (s.user || parseRoute(window.location.pathname).name === 'invite' ? 'done' : 'show') : v));
      })
      .catch(() => !quick && setBootErr(true)) // 지난 내용을 보고 있으면 그대로 둔다
      .finally(() => setBoot(false));
  }, [refreshSession, loadSession, navigate, setSess, quick]);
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

  // 홈을 보는 동안 이번 달 캘린더를 미리 불러 둔다 (처음 눌러도 바로 보이게, 2026-12-16)
  const roomId = sess.room?.id;
  useEffect(() => {
    if (boot || !roomId) return;
    const id = window.setTimeout(() => {
      const ym = monthOf(todayIso());
      if (peekView('month', ym) && peekView('todos')) return;
      Promise.all([backend.listEntries(firstDay(ym), lastDay(ym)), backend.listTodos()])
        .then(([es, ts]) => {
          putView('month', ym, es, true);
          putView('todos', '', ts, true);
        })
        .catch(() => {}); // 캘린더를 열 때 다시 부른다
    }, 800);
    return () => window.clearTimeout(id);
  }, [boot, roomId]);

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
  if (splash === 'show')
    return (
      <div className="relative mx-auto h-dvh max-w-[430px] overflow-hidden bg-paper">
        <LandingScreen onDone={endSplash} />
      </div>
    );
  if (boot || guard(route, sess)) return <div className="grain min-h-screen" aria-busy="true" />;

  const me = sess.user?.id ?? '';
  const partner = sess.room?.members.find((m) => m.id !== me);
  const devSwitch = backend.mode === 'local' && ['news', 'calendar', 'login', 'invite', 'settings', 'intro'].includes(route.name);

  // v7 화면: 가운데 430px 기둥, 높이는 화면 높이 (핸드오프 3장)
  if (V7_SCREENS.includes(route.name) && sess.room && sess.profile && sess.user) {
    const who = { me, meName: sess.profile.nickname, meGender: sess.profile.gender, partner };
    return (
      <NavContext.Provider value={navigate}>
        {/* Dear Diary는 날짜를 바꿔도 새로 켜지 않고 내용만 바꾼다 (2026-12-16) */}
        <div ref={screenRef} key={route.name === 'diaryDay' ? 'diary' : key} className="relative mx-auto h-dvh max-w-[430px] overflow-hidden bg-paper">
          {route.name === 'news' && <HomeScreen partner={partner} />}
          {route.name === 'calendar' && <CalendarScreen who={who} roomCreatedAt={sess.room.createdAt} />}
          {route.name === 'diaryDay' && <DiaryScreen date={route.date} who={who} />}
          {route.name === 'compose' && <ComposeScreen date={route.date} />}
          {route.name === 'settings' && <SettingsScreen user={sess.user} profile={sess.profile} room={sess.room} onChanged={refreshSession} />}
        </div>
        {/* 하단 메뉴가 있는 화면은 위에, 설정은 ‹ 버튼을 가리지 않게 아래에 */}
        {devSwitch && <DevPersonSwitch partnerName={partner?.nickname} place={route.name === 'settings' ? 'bottom' : 'top'} />}
      </NavContext.Provider>
    );
  }

  // 처음 들어오는 길 (v7): 같은 430px 기둥. 하단 메뉴 없음
  if (START_SCREENS.includes(route.name)) {
    const loggedIn = !!sess.user;
    return (
      <NavContext.Provider value={navigate}>
        <div ref={screenRef} key={key} className="relative mx-auto h-dvh max-w-[430px] overflow-hidden bg-paper">
          {route.name === 'intro' && <OnboardingScreen />}
          {route.name === 'nickname' && <NicknameStep loggedIn={loggedIn} onEnter={enter} />}
          {route.name === 'gender' && <GenderStep loggedIn={loggedIn} onEnter={enter} />}
          {route.name === 'anniversary' && <SinceStep loggedIn={loggedIn} onEnter={enter} profile={sess.profile} />}
          {route.name === 'login' && <LoginStep onEnter={enter} />}
          {route.name === 'invite' && <InviteScreen token={route.token} loggedIn={loggedIn} onEnter={enter} />}
          {route.name === 'created' && <RoomCreatedScreen />}
        </div>
        {/* 화면 위쪽 ‹ 와 아래쪽 버튼을 피해 위 오른쪽에. 온보딩은 오른쪽에 건너뛰기가 있어 왼쪽에 */}
        {devSwitch && <DevPersonSwitch partnerName={partner?.nickname} place={route.name === 'intro' ? 'top' : 'top-right'} />}
      </NavContext.Provider>
    );
  }

  return (
    <div className="grain min-h-screen">
      <InkFilterDefs />
      <div ref={screenRef} key={key} className="relative z-0 mx-auto min-h-screen max-w-[390px]">
        {route.name === 'notfound' && <NotFound onHome={() => navigate({ name: 'news' }, { replace: true })} />}
      </div>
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
