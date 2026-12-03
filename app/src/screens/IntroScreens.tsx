import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TextButton } from '../components/ui';
import { Stamp } from '../components/Receipt';
import { NickPill } from '../components/diary/DayArticle';
import { scrollBehavior } from '../lib/motion';
import { onboarded, pendingInvite } from '../services';
import type { Nav } from '../App';
import './IntroScreens.css';

/*
 * 랜딩페이지·온보딩 화면 (기획서 6-10, 6-11, 2026-12-03)
 * - 종이 바탕. 온보딩 그림은 따로 그리지 않고 앱의 실제 모양(기사 글·반응 칸·1면·다이어리 쪽)을 견본으로 작게 보여 준다. 누를 수 없다
 */

/** 랜딩페이지 (기획서 6-10, 2026-12-03): 로그인 전 첫 화면. 우리두리 로고 하나만, 종이 바탕 가운데
 *  - 약 1.5초 뒤 로고가 사라지며 다음 화면(온보딩 첫 장, 또는 로그인)으로. 그 전에 누르면 바로 넘어간다
 *  - 움직임 줄이기 설정이면 사라지는 모션 없이 바로 바뀐다 */
const LANDING_MS = 1500;
const LANDING_FADE_MS = 280;
export function LandingScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(false);
  const finish = () => { if (!done.current) { done.current = true; onDone(); } };
  useEffect(() => {
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const t1 = window.setTimeout(() => (still ? finish() : setLeaving(true)), LANDING_MS);
    const t2 = still ? 0 : window.setTimeout(finish, LANDING_MS + LANDING_FADE_MS);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <main
      className={`landing paper-page${leaving ? ' is-leaving' : ''}`}
      aria-label="우리두리"
      onClick={finish}
    >
      <h1 className="landing__logo">
        <span className="pp-logo sticker-text text-[48px] font-black tracking-tight">우리두리</span>
      </h1>
    </main>
  );
}

type Slide = { title: string; body: string; art: ReactNode };

/** 견본 사진 칸: 파스텔 바탕 + 그림 하나 */
const Photo = ({ tone, emoji }: { tone: 'sky' | 'blush' | 'butter'; emoji: string }) => (
  <span className={`ob-photo ob-photo--${tone}`}><span>{emoji}</span></span>
);

const SLIDES: Slide[] = [
  {
    title: '10초면 기사 한 편',
    body: '사진 한 장과 한 줄이면 오늘 데이트가 신문에 실려요',
    art: (
      <div className="ob-card">
        <p className="art__byline"><span>No. 12</span><span>D+413</span></p>
        <p className="art__dateline"><span>WEDNESDAY · DEC 3</span><span>하나</span></p>
        <p className="art__title">망원동 케이크 맛집을 찾았다</p>
        <Photo tone="butter" emoji="🍰" />
        <p className="ob-body">딸기 케이크 한 조각에 둘 다 말이 없어졌다. 다음엔 초코로.</p>
      </div>
    ),
  },
  {
    title: '상대는 반응만',
    body: '도장 하나, 답글 한 줄이면 같이 쓰는 거예요',
    art: (
      <div className="ob-card">
        <p className="art__title">망원동 케이크 맛집을 찾았다</p>
        <p className="ob-body">딸기 케이크 한 조각에 둘 다 말이 없어졌다.</p>
        <div className="ob-cut" />
        <p className="art__reply"><NickPill name="도윤" gender="male" /><span className="art__reply-text">다음엔 내가 살게!</span></p>
        <div className="art__stamp-row">
          <span className="art__stamp"><Stamp mark={{ by: '', shape: 'heart', label: '또 가자', rot: -10, x: 0, y: 0 }} size={64} ink={false} /></span>
        </div>
      </div>
    ),
  },
  {
    title: '매주 새 신문',
    body: '둘이 고른 기사가 이번 주 1면이 돼요',
    art: (
      <div className="ob-card ob-card--front">
        <p className="ob-mast">The UriDuri Times</p>
        <div className="ob-rules" />
        <p className="ob-sub">우리두리 신문 · D+413</p>
        <p className="art__dateline"><span>둘이 고른 1면 · DEC 3</span><span>도윤</span></p>
        <Photo tone="sky" emoji="🌅" />
        <p className="ob-front-title">첫 일출을 같이 봤다</p>
      </div>
    ),
  },
  {
    title: '기록은 우리 손에',
    body: '꾸민 쪽은 이미지로, 전부는 백업으로 남겨요',
    art: (
      <div className="ob-card ob-card--note">
        <span className="ob-tape" />
        <span className="ob-polaroid ob-polaroid--a"><Photo tone="blush" emoji="🎡" /></span>
        <span className="ob-polaroid ob-polaroid--b"><Photo tone="sky" emoji="🌊" /></span>
        <span className="ob-sticker ob-sticker--a">💌</span>
        <span className="ob-sticker ob-sticker--b">⭐</span>
        <span className="ob-hand">우리 첫 바다!</span>
        <span className="ob-chips"><span className="ob-chip">이미지 저장</span><span className="ob-chip">전체 백업</span></span>
      </div>
    ),
  },
];

/** 온보딩 화면 4장 (기획서 6-11): 옆으로 밀거나 다음으로 넘기기, 아래 점, 오른쪽 위 건너뛰기(마지막 장에서는 숨김). 다음은 닉네임 */
export function IntroScreen({ nav }: { nav: Nav }) {
  const [i, setI] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const last = i === SLIDES.length - 1;

  const go = (n: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: scrollBehavior() });
    setI(n);
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setI(Math.round(el.scrollLeft / el.clientWidth));
  };
  const finish = () => {
    onboarded.set();
    nav({ name: 'nickname' });
  };
  // 초대 링크로 들어온 사람도 같은 소개를 본다. 토큰은 pendingInvite에 남아 있다
  const invited = !!pendingInvite.get();

  return (
    <main className="ob paper-page">
      <div className="ob__top">
        {invited && i === 0 ? <p className="ob__invited">초대받았어요</p> : <span />}
        {!last && <TextButton className="ob__skip" onClick={finish}>건너뛰기</TextButton>}
      </div>
      <h1 className="sr-only">우리두리 소개</h1>
      <div ref={track} onScroll={onScroll} className="ob__track" aria-roledescription="carousel" aria-label="앱 소개">
        {SLIDES.map((s, n) => (
          <section
            key={s.title}
            className="ob__slide"
            aria-roledescription="slide"
            aria-label={`${n + 1} / ${SLIDES.length}: ${s.title}`}
            aria-hidden={n !== i}
          >
            <div className="ob__art" aria-hidden="true">{s.art}</div>
            <div className="ob__text">
              <h2 className="ob__title">{s.title}</h2>
              <p className="ob__body">{s.body}</p>
            </div>
          </section>
        ))}
      </div>
      <div className="ob__foot">
        <div className="ob__dots">
          {SLIDES.map((s, n) => (
            <button
              key={s.title}
              type="button"
              className="ob__dot"
              aria-label={`${n + 1}번째 소개 보기`}
              aria-current={n === i ? 'step' : undefined}
              onClick={() => go(n)}
            />
          ))}
        </div>
        <button type="button" className="news-primary ob__next" onClick={() => (last ? finish() : go(i + 1))}>
          {last ? '시작하기' : '다음'}
        </button>
      </div>
    </main>
  );
}
