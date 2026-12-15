// 처음 들어오는 길 (prd v7 6-4, dev/uriduri/prompts/05-처음-들어오는-길.md, 시안 screens/Start.tsx)
// 랜딩 → 온보딩 → 닉네임 → 성별 → 사귄 날 → 로그인 → 방이 생겼어요 (방 만드는 사람)
// 초대 → 온보딩 → 닉네임 → 성별 → 로그인 → 방에 들어가요 (초대받은 사람)
// 로그인은 맨 끝. 그 전에 적은 값은 기기에 들고 있다가(services/index.ts pending*) 로그인하는 순간 저장한다.
// 예전 화면(screens/AuthScreens.tsx, IntroScreens.tsx)은 그대로 두고 라우트에서만 뺐다.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNav } from '../../components/v7/nav';
import { DateWheel, GenderPicker } from '../../components/v7/pickers';
import { Dialog, IconButton, PrimaryButton, Screen, SoftButton, Status, TextButton } from '../../components/v7/ui';
import { useInviteShare } from '../../components/v7/useInviteShare';
import { todayIso } from '../../lib/dates';
import type { Route } from '../../lib/route';
import { isoToYmd, ymdToIso } from '../../lib/settings';
import { clashResult, LINK_DIALOG, linkResult, loginKind, nextStep, prevStep, slideDir, stepDots, type LinkResult, type SetupStep } from '../../lib/start';
import { clip, countChars, isValidText, LIMITS } from '../../lib/text';
import {
  backend,
  clearPending,
  lastProvider,
  loginFailed,
  onboarded,
  pendingAnniversary,
  pendingGender,
  pendingInvite,
  pendingNickname,
  pendingStep,
  rememberProvider,
  type Gender,
  type Profile,
  type Provider,
} from '../../services';

/** 사람·방 정보를 다시 읽고 그 화면으로 (App이 둘을 한 번에 바꿔서 중간에 다른 화면으로 튀지 않는다) */
export type Enter = (to: Route) => Promise<void>;

function Logo() {
  return (
    <span lang="en" translate="no" className="font-masthead text-masthead font-bold">
      The UriDuri Times
    </span>
  );
}

/* ---------- 랜딩 ---------- */
/** 로고만. 1.5초 뒤 로고가 옅어지며 온보딩으로, 누르면 바로. 움직임 줄이기여도 넘어가기는 한다 (2차 접근성 2.2.1) */
const LANDING_MS = 1500;
const FADE_MS = 280;
export function LandingScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };
  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t1 = window.setTimeout(() => (still ? finish() : setLeaving(true)), LANDING_MS);
    const t2 = still ? 0 : window.setTimeout(finish, LANDING_MS + FADE_MS);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen>
      <h1 className="m-0 flex flex-1">
        <button type="button" onClick={finish} className={`flex flex-1 cursor-pointer items-center justify-center ${leaving ? 'anim-fade-out' : ''}`}>
          <Logo />
        </button>
      </h1>
    </Screen>
  );
}

/* ---------- 단계 옮기기 움직임 ---------- */
// 마지막으로 보인 단계. 새 단계가 그려질 때 비교해 앞으로면 왼쪽, 뒤로면 오른쪽으로 밀려 들어온다
let shownStep: SetupStep | null = null;
/** 온보딩 [다음]에서 닉네임 ‹ 로 돌아오면 마지막 장부터 */
let introStartPage = 1;

function useSlide(step: SetupStep) {
  const dir = useMemo(() => slideDir(shownStep, step), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    shownStep = step;
  }, [step]);
  return dir ? `anim-step-${dir}` : '';
}

function Dots({ at, total, label }: { at: number; total: number; label: string }) {
  return (
    <div role="img" aria-label={`${at} / ${total}${label}`} className="flex gap-2">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 w-1.5 rounded-full ${i + 1 === at ? 'bg-ink' : 'border border-ink-soft'}`} />
      ))}
    </div>
  );
}

/** 정보 묻기·로그인 화면 틀: 위에 ‹ 와 단계 점, 가운데 내용, 아래 버튼 */
function SetupFrame({ step, invited, back, dots = true, children, foot }: { step: SetupStep; invited: boolean; back?: () => void; dots?: boolean; children: ReactNode; foot: ReactNode }) {
  const slide = useSlide(step);
  const d = stepDots(step, invited);
  return (
    <Screen>
      <div className={`flex min-h-0 flex-1 flex-col ${slide}`}>
        <div className="relative flex h-[58px] shrink-0 items-center justify-center">
          {back && (
            <div className="absolute top-1/2 left-1 -translate-y-1/2">
              <IconButton icon="back" label="뒤로" onClick={back} />
            </div>
          )}
          {dots && d.at > 0 && <Dots at={d.at} total={d.total} label="단계" />}
        </div>
        <main className="flex min-h-0 flex-1 flex-col px-4 pb-safe">
          <div className="flex flex-1 flex-col justify-center">{children}</div>
          {foot}
        </main>
      </div>
    </Screen>
  );
}

/* ---------- 온보딩 ---------- */
/** 그림 자리 3:4 + 제목·한 줄 + 점 + [다음], 마지막 장은 [시작하기].
    소개 문장은 A안 (2026-12-14 대표 결정, prd 8장). 줄은 뜻이 나뉘는 곳에서 직접 바꾸고, 단어 중간에서는 끊지 않는다.
    그림은 PNG(public/intro/intro-1~4.png, 2026-12-14). 코드 그림(components/v7/IntroArt)을 900×1200으로 뽑은 것.
    진짜 그림이 생기면 같은 이름의 파일만 바꾸면 된다. */
const INTRO_IMG = [1, 2, 3, 4].map((n) => `/intro/intro-${n}.png`);
const INTRO: { title: [string, string]; line: [string, string] | [string] }[] = [
  { title: ['오늘을', '사진 한 장으로'], line: ['한 줄이면 둘의 기록이 돼요'] }, // 한 줄로 (2026-12-14 사용자 요청)
  { title: ['서로의 하루에', '답해요'], line: ['하트를 누르고', '한 줄 답글을 남겨요'] },
  { title: ['이번 주 1면을', '골라요'], line: ['둘이 고른 기록이', '홈의 신문 1면이 돼요'] },
  { title: ['한 달이', '사진 달력으로'], line: ['할 일도', '같이 적어 두어요'] },
];
const PAGES = INTRO.length;
export function OnboardingScreen() {
  const nav = useNav();
  const invited = !!pendingInvite.get();
  const [page, setPage] = useState(() => {
    const p = introStartPage;
    return p;
  });
  const [dir, setDir] = useState<'fwd' | 'back' | null>(null);
  const slide = useSlide('intro');
  useEffect(() => {
    introStartPage = 1;
    pendingStep.set('intro');
    INTRO_IMG.forEach((src) => { new Image().src = src; }); // 다음 장 그림을 미리 받아 두기
  }, []);
  const last = page === PAGES;
  const finish = () => {
    onboarded.set();
    nav({ name: 'nickname' });
  };
  const next = () => {
    if (last) return finish();
    setDir('fwd');
    setPage(page + 1);
  };
  return (
    <Screen>
      <div className={`flex min-h-0 flex-1 flex-col ${slide}`}>
        <div className="flex h-[58px] shrink-0 items-center justify-between px-4">
          <span className="text-small font-semibold text-ink-soft">{invited ? '초대받았어요' : ''}</span>
          {!last && (
            <TextButton onClick={finish} className="justify-end">
              건너뛰기
            </TextButton>
          )}
        </div>
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-safe">
          <div key={page} className={`flex min-h-0 flex-1 flex-col ${dir ? `anim-step-${dir}` : ''}`}>
            <div aria-hidden="true" className="mt-2 flex aspect-[3/4] max-h-full min-h-0 w-full shrink items-center justify-center self-center">
              <img src={INTRO_IMG[page - 1]} alt="" width={900} height={1200} decoding="async" className="h-full w-full object-contain" />
            </div>
            <div className="flex-1" />
            {/* 글자 크기: 제목은 다음 질문 화면과 같은 24px, 설명 16px (2026-12-14 사용자 요청, 예전 18·14px) */}
            <h1 className="m-0 mt-6 text-center font-serif text-masthead leading-[1.3] font-bold break-keep outline-none">
              {INTRO[page - 1].title[0]}
              <br />
              {INTRO[page - 1].title[1]}
            </h1>
            {/* 한 줄인 장도 두 줄 높이를 잡아 두어, 장을 넘겨도 점·버튼이 그 자리에 있게 */}
            <p className="mt-3 mb-0 min-h-[3em] text-center text-[16px] leading-[1.5] text-ink-soft break-keep">
              {INTRO[page - 1].line[0]}
              {INTRO[page - 1].line[1] && (
                <>
                  <br />
                  {INTRO[page - 1].line[1]}
                </>
              )}
            </p>
          </div>
          <div className="mt-6 flex justify-center">
            <Dots at={page} total={PAGES} label="장" />
          </div>
          <PrimaryButton className="mt-4" onClick={next}>
            {last ? '시작하기' : '다음'}
          </PrimaryButton>
        </main>
      </div>
    </Screen>
  );
}

/* ---------- 정보 묻기 ---------- */
const Question = ({ children }: { children: ReactNode }) => <h1 className="m-0 mb-8 text-center font-serif text-masthead leading-[1.3] font-bold outline-none">{children}</h1>;

/** 실패 한 줄: 자리를 미리 두고 글만 바꾼다 */
const ErrLine = ({ text }: { text: string }) => (
  <p role="alert" className={`m-0 text-center text-label text-seal-ink ${text ? 'mb-2' : ''}`}>
    {text}
  </p>
);
const SAVE_FAIL = '저장하지 못했어요. 다시 해 주세요';

/** 로그인 전(정보 묻기)이면 기기에 들고 있고, 로그인 뒤(이미 계정이 있어요·방을 지운 뒤)면 바로 저장한다 */
type StepProps = { loggedIn: boolean; onEnter: Enter };

export function NicknameStep({ loggedIn, onEnter }: StepProps) {
  const nav = useNav();
  const invited = !!pendingInvite.get();
  const [nick, setNick] = useState(() => (loggedIn ? '' : (pendingNickname.get() ?? '')));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!loggedIn) pendingStep.set('nickname');
  }, [loggedIn]);
  const ok = isValidText(nick, LIMITS.nickname);
  const change = (v: string) => {
    const c = clip(v, LIMITS.nickname);
    setNick(c);
    if (!loggedIn) pendingNickname.set(c); // 새로 고침해도 남게
  };
  const next = async () => {
    if (!ok || busy) return;
    if (!loggedIn) {
      pendingNickname.set(nick.trim());
      nav({ name: nextStep('nickname', invited) });
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await backend.saveNickname(nick);
      await onEnter({ name: 'gender' });
    } catch {
      setErr(SAVE_FAIL);
      setBusy(false);
    }
  };
  const prev = prevStep('nickname', invited, false);
  const token = pendingInvite.get();
  return (
    <SetupFrame
      step="nickname"
      invited={invited}
      back={loggedIn ? undefined : () => {
        if (prev === 'invite' && token) nav({ name: 'invite', token });
        else {
          introStartPage = PAGES;
          nav({ name: 'intro' });
        }
      }}
      foot={
        <>
          <ErrLine text={err} />
          {!invited && !loggedIn && (
            <TextButton onClick={() => nav({ name: 'login' })} className="self-center">
              이미 계정이 있어요
            </TextButton>
          )}
          <PrimaryButton className="mt-2" disabled={!ok} busy={busy} onClick={() => void next()}>
            다음
          </PrimaryButton>
        </>
      }
    >
      <Question>닉네임을 정해 주세요</Question>
      <div className="field-line flex items-center border-b border-ink">
        <label className="sr-only" htmlFor="setup-nick">
          닉네임
        </label>
        <input
          id="setup-nick"
          name="nickname"
          autoComplete="nickname"
          spellCheck={false}
          enterKeyHint="next"
          value={nick}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) void next();
          }}
          className="field h-11 min-w-0 flex-1 bg-transparent pl-8 text-center text-input"
        />
        <span className="w-8 text-right text-tiny font-semibold text-ink-soft tnum">
          {countChars(nick)}/{LIMITS.nickname}
        </span>
      </div>
    </SetupFrame>
  );
}

export function GenderStep({ loggedIn, onEnter }: StepProps) {
  const nav = useNav();
  const invited = !!pendingInvite.get();
  // 처음부터 하나 고른 상태 (핸드오프 4장)
  const [g, setG] = useState<Gender>(() => pendingGender.get() ?? 'female');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!loggedIn) pendingStep.set('gender');
  }, [loggedIn]);
  const pick = (v: Gender) => {
    setG(v);
    if (!loggedIn) pendingGender.set(v);
  };
  const next = async () => {
    if (!loggedIn) {
      pendingGender.set(g);
      nav({ name: nextStep('gender', invited) });
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await backend.saveGender(g);
      const token = pendingInvite.get();
      await onEnter(token ? { name: 'invite', token } : { name: 'anniversary' });
    } catch {
      setErr(SAVE_FAIL);
      setBusy(false);
    }
  };
  return (
    <SetupFrame
      step="gender"
      invited={invited}
      back={loggedIn ? undefined : () => nav({ name: 'nickname' })}
      foot={
        <>
          <ErrLine text={err} />
          <PrimaryButton className="mt-2" busy={busy} onClick={() => void next()}>
            다음
          </PrimaryButton>
        </>
      }
    >
      <Question>성별을 골라 주세요</Question>
      <GenderPicker value={g} onChange={pick} />
    </SetupFrame>
  );
}

/**
 * 사귄 날. 처음 값은 오늘, 미래·없는 날은 고를 수 없다(DateWheel).
 * 로그인 뒤에 오면(방을 지웠거나 상대가 방을 지운 뒤 다시 로그인) [다음]이 바로 새 방을 만든다 — prd 6-5 "처음처럼 새 방".
 * 이때는 ‹ 와 단계 점이 없다(다시 로그인 화면과 같게).
 */
export function SinceStep({ loggedIn, onEnter, profile }: StepProps & { profile?: Profile | null }) {
  const nav = useNav();
  const today = todayIso();
  const [date, setDate] = useState(() => (loggedIn ? today : (pendingAnniversary.get() ?? today)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!loggedIn) pendingStep.set('anniversary');
  }, [loggedIn]);
  // 상대가 방을 지운 사람: 예전 '방이 삭제됐어요' 안내는 두지 않는다(prd 6-5). 표시만 지운다
  useEffect(() => {
    if (profile?.roomDeletedNotice) void backend.clearRoomDeletedNotice().catch(() => {});
  }, [profile?.roomDeletedNotice]);
  const change = (iso: string) => {
    setDate(iso);
    if (!loggedIn) pendingAnniversary.set(iso);
  };
  const next = async () => {
    if (!loggedIn) {
      pendingAnniversary.set(date);
      nav({ name: 'login' });
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await backend.createRoom(date);
      await onEnter({ name: 'created' });
    } catch {
      setErr('방을 만들지 못했어요. 다시 해 주세요');
      setBusy(false);
    }
  };
  return (
    <SetupFrame
      step="anniversary"
      invited={false}
      dots={!loggedIn}
      back={loggedIn ? undefined : () => nav({ name: 'gender' })}
      foot={
        <>
          <ErrLine text={err} />
          <PrimaryButton className="mt-2" busy={busy} onClick={() => void next()}>
            다음
          </PrimaryButton>
        </>
      }
    >
      <Question>언제부터 사귀었나요?</Question>
      <DateWheel initial={isoToYmd(date)} today={today} onChange={(v) => change(ymdToIso(v))} />
    </SetupFrame>
  );
}

/* ---------- 로그인 ---------- */
const PROVIDER_LABEL: Record<Provider, string> = { kakao: '카카오로 시작하기', google: '구글로 시작하기' };

/** 카카오·구글 공식 모양 (2026-12-14 사용자 결정). 로고 색은 각 회사가 정한 값 그대로 */
function ProviderLogo({ p }: { p: Provider }) {
  if (p === 'kakao')
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
        <path fill="currentColor" d="M12 3.6c-5.08 0-9.2 3.24-9.2 7.24 0 2.6 1.74 4.88 4.36 6.16l-.9 3.3c-.08.3.26.53.51.36l3.94-2.6c.42.05.85.07 1.29.07 5.08 0 9.2-3.24 9.2-7.29S17.08 3.6 12 3.6z" />
      </svg>
    );
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function ProviderButton({ p, recent, busy, disabled, onClick }: { p: Provider; recent: boolean; busy: boolean; disabled: boolean; onClick: () => void }) {
  const look = p === 'kakao' ? 'bg-kakao text-kakao-ink' : 'border border-google-line bg-card text-google-ink';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      // `최근` 표지는 버튼 이름에 함께 넣는다 (2차 리뷰)
      aria-label={recent ? `${PROVIDER_LABEL[p]}, 최근 사용` : undefined}
      className={`relative flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-body font-semibold disabled:cursor-default ${look} ${disabled && !busy ? 'opacity-35' : ''}`}
    >
      <ProviderLogo p={p} />
      {PROVIDER_LABEL[p]}
      {recent && (
        <span aria-hidden="true" className="absolute -top-2 right-4 rounded-full bg-ink px-2 py-0.5 text-tiny font-semibold text-paper">
          최근
        </span>
      )}
    </button>
  );
}

/** 로그인 화면 모양만. kind: 처음 · 초대받은 사람 · 다시 로그인(‹ 와 점 없음) */
function LoginLayout({ kind, back, err, busy, onLogin }: { kind: 'first' | 'invited' | 'relogin'; back?: () => void; err: string; busy: Provider | null; onLogin: (p: Provider) => void }) {
  const last = lastProvider();
  const relogin = kind === 'relogin';
  return (
    <SetupFrame
      step="login"
      invited={kind === 'invited'}
      dots={!relogin}
      back={relogin ? undefined : back}
      foot={
        <div className="flex flex-col gap-2">
          <ErrLine text={err} />
          <ProviderButton p="kakao" recent={last === 'kakao'} busy={busy === 'kakao'} disabled={!!busy} onClick={() => onLogin('kakao')} />
          <ProviderButton p="google" recent={last === 'google'} busy={busy === 'google'} disabled={!!busy} onClick={() => onLogin('google')} />
          {/* 약관 문서가 아직 없어 글자만 (2026-12-14 사용자 결정) */}
          <p className="mt-2 mb-0 text-center text-meta text-ink-soft">시작하면 이용약관과 개인정보 처리방침에 동의하게 돼요</p>
        </div>
      }
    >
      <h1 className="m-0 self-center outline-none">
        <Logo />
      </h1>
    </SetupFrame>
  );
}

/** 로그인 직후 할 일: 로그인 전에 적은 닉네임·성별을 계정에 저장하고, 갈 화면을 정한다.
 *  기기 안 모드는 로그인 버튼 바로 뒤에, 서버 모드는 카카오·구글에서 돌아왔을 때 App이 부른다 (2026-12-15) */
export async function afterLogin(p: Provider): Promise<Route> {
  rememberProvider(p);
  // 로그인 전에 적은 닉네임·성별을 계정에 저장. 이미 계정에 있으면 그대로 둔다
  let prof = await backend.getProfile();
  const nick = pendingNickname.get();
  if (!prof && nick && isValidText(nick, LIMITS.nickname)) {
    await backend.saveNickname(nick);
    prof = await backend.getProfile();
  }
  const g = pendingGender.get();
  if (prof && !prof.gender && g) await backend.saveGender(g);
  const invite = pendingInvite.get();
  let to: Route = { name: 'news' }; // 방이 있으면 홈. 정보가 모자라면 App이 그 단계로 보낸다
  if (invite) to = { name: 'invite', token: invite };
  else if (prof) {
    const since = pendingAnniversary.get();
    if (since && !(await backend.getMyRoom())) {
      await backend.createRoom(since);
      to = { name: 'created' };
    }
  }
  // 초대 토큰은 방에 들어갈 때까지 남긴다. 나머지는 계정에 저장했으니 비운다
  clearPending();
  if (invite) pendingInvite.set(invite);
  return to;
}

export function LoginStep({ onEnter }: { onEnter: Enter }) {
  const nav = useNav();
  const token = pendingInvite.get();
  const [kind] = useState(() => loginKind({ invited: !!token, hadLogin: !!lastProvider(), signingUp: !!pendingNickname.get() }));
  const [busy, setBusy] = useState<Provider | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (kind !== 'relogin') pendingStep.set('login');
  }, [kind]);

  // 서버 모드에서 카카오·구글에 다녀왔는데 로그인이 안 됐으면(취소·오류) 지금 있는 실패 문구를 띄운다
  useEffect(() => {
    if (loginFailed.take()) setErr('로그인하지 못했어요. 다시 눌러 주세요');
  }, []);

  const login = async (p: Provider) => {
    setBusy(p);
    setErr('');
    try {
      await backend.signIn(p); // 서버 모드는 여기서 카카오·구글 화면으로 떠난다. 돌아오면 App이 afterLogin을 부른다
      await onEnter(await afterLogin(p));
    } catch {
      setErr('로그인하지 못했어요. 다시 눌러 주세요');
      setBusy(null);
    }
  };

  const back = () => {
    const prev = prevStep('login', kind === 'invited', !!pendingAnniversary.get());
    nav({ name: prev === 'invite' ? 'gender' : prev });
  };
  return <LoginLayout kind={kind} back={back} err={err} busy={busy} onLogin={(p) => void login(p)} />;
}

/* ---------- 방이 생겼어요 ---------- */
/** [초대 링크 보내기](공유창) · [링크 복사] · 나중에 보낼게요 — 어느 쪽이든 홈(혼자일 때) */
export function RoomCreatedScreen() {
  const nav = useNav();
  const [status, setStatus] = useState<string>();
  const { sendInvite, copyInvite, inviting } = useInviteShare(true, setStatus);
  const home = () => nav({ name: 'news' }, { replace: true });
  return (
    <Screen>
      <main className="flex flex-1 flex-col justify-center px-4 pb-safe">
        <Status text={status} />
        <h1 className="m-0 text-center font-serif text-masthead leading-[1.3] font-bold outline-none">방이 생겼어요</h1>
        <PrimaryButton className="mt-8" busy={inviting} onClick={() => void sendInvite().then(home)}>
          초대 링크 보내기
        </PrimaryButton>
        <SoftButton className="mt-2" onClick={() => void copyInvite().then(home)}>
          링크 복사
        </SoftButton>
        <TextButton className="mt-4 self-center" onClick={home}>
          나중에 보낼게요
        </TextButton>
      </main>
    </Screen>
  );
}

/* ---------- 초대 ---------- */
/**
 * 초대 링크 /i/토큰.
 * 로그인 전: 로고 → `초대받았어요` → [시작하기] (초대한 사람 이름은 보이지 않는다).
 * 로그인 뒤: 링크를 확인해 방에 들어가요(잠깐 뒤 홈) 또는 못 쓰는 링크 창.
 */
export function InviteScreen({ token, loggedIn, onEnter }: { token: string; loggedIn: boolean; onEnter: Enter }) {
  useEffect(() => {
    pendingInvite.set(token);
  }, [token]);
  if (!loggedIn) return <InviteLanding />;
  return <InviteCheck token={token} onEnter={onEnter} />;
}

function InviteLanding() {
  const nav = useNav();
  return (
    <Screen>
      <main className="flex flex-1 flex-col px-4 pb-safe">
        <div className="flex flex-1 flex-col items-center justify-center">
          <h1 className="m-0 outline-none">
            <Logo />
          </h1>
          <p className="mt-4 mb-0 text-body">초대받았어요</p>
        </div>
        <PrimaryButton
          onClick={() => {
            introStartPage = 1;
            nav({ name: 'intro' });
          }}
        >
          시작하기
        </PrimaryButton>
      </main>
    </Screen>
  );
}

const JOIN_MS = 1500;
function InviteCheck({ token, onEnter }: { token: string; onEnter: Enter }) {
  const [state, setState] = useState<{ r: LinkResult | 'checking'; name?: string }>({ r: 'checking' });
  const started = useRef(false);
  useEffect(() => {
    // 한 번만 확인한다: 들어간 뒤 사람·방 정보가 다시 읽혀도 '이미 이 방'으로 바뀌어 넘어가지 않게
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const peek = await backend.peekInvite(token);
        let r = linkResult(peek.status);
        if (r === 'has-room') r = clashResult(peek.ifFree, peek.alone); // 둘이 각자 방을 만든 경우 (prd 6-4)
        if (r === 'join') r = linkResult((await backend.acceptInvite(token)).status);
        if (r === 'home') {
          clearPending();
          await onEnter({ name: 'news' });
          return;
        }
        if (r === 'join') clearPending();
        setState({ r, name: peek.creatorNickname });
      } catch {
        setState({ r: 'bad-link' });
      }
    })();
  }, [token, onEnter]);

  // 방에 들어가요: 잠깐 보이고 홈으로. 누르면 바로
  const left = useRef(false);
  const goHome = () => {
    if (left.current) return;
    left.current = true;
    void onEnter({ name: 'news' });
  };
  useEffect(() => {
    if (state.r !== 'join') return;
    const t = window.setTimeout(goHome, JOIN_MS);
    return () => window.clearTimeout(t);
  }, [state.r]); // eslint-disable-line react-hooks/exhaustive-deps

  // [내 방 지우고 들어가기] → 확인 창 → 내 빈 방을 지우고 상대 방으로 (prd 6-4, 2026-12-15)
  const [asking, setAsking] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [switchErr, setSwitchErr] = useState('');
  const switchRoom = async () => {
    setSwitching(true);
    setSwitchErr('');
    try {
      const r = linkResult((await backend.switchRoomByInvite(token)).status);
      if (r === 'join') {
        clearPending();
        setAsking(false);
        setState((s) => ({ ...s, r: 'join' }));
      } else {
        setAsking(false);
        setState((s) => ({ ...s, r: r === 'has-room' ? 'has-room' : r === 'room-full' ? 'room-full' : 'bad-link' }));
      }
    } catch {
      setSwitchErr('들어가지 못했어요. 다시 해 주세요');
    } finally {
      setSwitching(false);
    }
  };

  if (state.r === 'checking') return <Screen><Status text="확인하는 중" /></Screen>;
  if (state.r === 'join' || state.r === 'home') {
    return (
      <Screen>
        <main className="relative flex flex-1 flex-col items-center justify-center">
          <h1 className="m-0 outline-none">
            <Logo />
          </h1>
          {/* 상태 알림과 버튼을 나눈다 (2차 코드 리뷰) */}
          <p role="status" className="mt-4 mb-0 text-body">
            {state.name ? `${state.name} 님의 방에 들어가요` : '방에 들어가요'}
          </p>
          <button type="button" aria-label="바로 들어가기" onClick={goHome} className="absolute inset-0 cursor-pointer" />
        </main>
      </Screen>
    );
  }
  const d = LINK_DIALOG[state.r === 'can-switch' ? 'has-room' : state.r];
  const out = () => {
    clearPending();
    // 처음으로: 로그인은 되어 있으니 방이 없으면 새 방 만들기(사귄 날)로. 우리 방으로: 홈
    void onEnter({ name: 'news' });
  };
  return (
    <div className="relative h-full">
      <LoginLayout kind="invited" back={() => {}} err="" busy={null} onLogin={() => {}} />
      {state.r === 'can-switch' && asking ? (
        <Dialog title={`내 방과 기록을 지우고 ${state.name ? `${state.name} 님의` : '이'} 방에 들어갈까요?`} error={switchErr}>
          <SoftButton onClick={() => !switching && setAsking(false)}>취소</SoftButton>
          <PrimaryButton onClick={switchRoom} busy={switching}>들어가기</PrimaryButton>
        </Dialog>
      ) : (
        <Dialog title={d.title}>
          {state.r === 'can-switch' ? (
            <div className="flex w-full flex-col gap-2">
              <PrimaryButton onClick={() => setAsking(true)}>내 방 지우고 들어가기</PrimaryButton>
              <SoftButton onClick={out}>{d.button}</SoftButton>
            </div>
          ) : (
            <PrimaryButton onClick={out}>{d.button}</PrimaryButton>
          )}
        </Dialog>
      )}
    </div>
  );
}
