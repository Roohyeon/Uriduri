import { useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { STAMP_EXAMPLES, STAMP_MAX, type Receipt, type StampMark } from '../../data';
import { LIMITS, clip, countChars, isValidText } from '../../lib/text';
import { composeArticle, FIVE_W_FIELDS, hasFiveW, prefillFiveW } from '../../lib/fiveW';
import { loadDraft, saveDraft, type Draft } from '../../lib/drafts';
import { pickState } from '../../lib/cover';
import { preparePhoto } from '../../services/photos';
import { backend, type FiveW, type Gender, type Member, type PreparedPhoto } from '../../services';
import { Sheet } from '../ui';
import { WEEKDAY_KO, weekdayOf } from '../paper/types';
import './article.css';

/*
 * 기사 글 (기획서 6-1 ~ 6-4, design.md 5장, 2026-12-03)
 * 위에서 아래로 (2026-12-08 캔버스): 날짜줄(날짜 … 기울인 와인색 No.) → 대표 사진(4:3) → 제목 줄(오른쪽 끝 우편 소인 도장)
 *   → 내용 → (발행 뒤) 점선 → 반응 칸(답글) → 맨 아래 줄(글쓴이 … 찜 하트 · 상대 글이면 말풍선) → 대표화면으로 지정하기
 * - 내 기사 글을 꾹 누르면(0.5초) 수정하기 · 삭제하기 메뉴. 상대 기사 글에는 메뉴가 없다
 * - 상대 기사 글은 말풍선을 눌러 답글 칸을 연다: 내 닉네임 알약 · 입력칸(커서만) · 도장 아이콘 · 보내기 아이콘
 * - 상자로 감싸지 않는다. 내 글과 상대 글 모두 ink
 * - NewsArticle: 발행한 기사 글 (일기면·기사 글 상세)
 * - DraftArticle: 쓰는 중인 기사 글 (일기면에서 새로 쓰기, 상세에서 고치기). 반응 칸은 없다
 */

/** 12월 2일 화요일 */
export const longKo = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 ${WEEKDAY_KO[weekdayOf(iso)]}`;
};
/** 받침에 맞는 이/가 */
export const iGa = (name: string) => {
  const c = name.trim().slice(-1).charCodeAt(0);
  return `${name}${c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? '이' : '가'}`;
};

/* ───────── 작은 조각 ───────── */

/** 닉네임 알약: 여자 pill-pink, 남자 pill-blue, 모르면 ink 테두리 (design.md 5장) */
export function NickPill({ name, gender }: { name: string; gender?: Gender }) {
  return <span className={`nick-pill${gender ? ` nick-pill--${gender}` : ''}`}>{name}</span>;
}

export function HeartGlyph({ filled, size = 22 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 19.5s-7.5-4.6-7.5-10A4 4 0 0 1 12 7a4 4 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10Z" />
    </svg>
  );
}

function CameraGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" /><circle cx="12" cy="13.2" r="3.4" />
    </svg>
  );
}

/** 날짜줄: 왼쪽 날짜 · 오른쪽 끝 기울인 와인색 No.번호 (2026-12-08, 바이라인의 D+는 뺐다) */
export function Dateline({ iso, no }: { iso: string; no: string }) {
  return (
    <p className="art__dateline">
      <span>{longKo(iso)}</span>
      <span className="art__no">No.{no}</span>
    </p>
  );
}

/** 글에 맞춰 높이가 늘어나는 글 칸 */
function AutoText({ value, onChange, label, placeholder, className, maxLength, describedBy, autoFocus }: {
  value: string; onChange: (v: string) => void; label: string; placeholder?: string; className: string; maxLength: number; describedBy?: string; autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  // 말풍선으로 열면 바로 쓸 수 있게 커서를 넣는다
  useEffect(() => { if (autoFocus) ref.current?.focus({ preventScroll: true }); }, [autoFocus]);
  return (
    <textarea
      ref={ref}
      className={className}
      value={value}
      rows={1}
      aria-label={label}
      aria-describedby={describedBy}
      placeholder={placeholder}
      onChange={(e) => onChange(clip(e.target.value, maxLength))}
    />
  );
}

/* ───────── 아이콘 ───────── */

function BubbleGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-8.5L6 20v-3.5H5a1.5 1.5 0 0 1-1.5-1.5V6.5A1.5 1.5 0 0 1 5 5Z" />
    </svg>
  );
}
function StampGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M9.5 3.5h5v4.2c0 .9.5 1.7 1.3 2.1l2.7 1.4v3.3h-13v-3.3l2.7-1.4c.8-.4 1.3-1.2 1.3-2.1V3.5Z" />
      <path d="M5 18.5h14" />
    </svg>
  );
}
function SendGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M20.5 3.5 3.5 10.5l7 3 3 7 7-17Z" />
      <path d="m10.5 13.5 4-4" />
    </svg>
  );
}
function ClearGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function WarnGlyph() {
  return (
    <svg className="art__reply-warn" width="18" height="18" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
      <circle cx="7" cy="7" r="6.5" fill="currentColor" />
      <path d="M7 3.6v4" stroke="#fcfcfa" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="7" cy="10.2" r="0.9" fill="#fcfcfa" />
    </svg>
  );
}

/** 사진 둘레의 연필 선 테두리 (캔버스 2026-12-08) */
function PencilFrame() {
  const id = `pf${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg className="art__pencil" aria-hidden="true" focusable="false" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs>
        <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={3} result="wobble" />
          <feDisplacementMap in="SourceGraphic" in2="wobble" scale={0.45} xChannelSelector="R" yChannelSelector="G" result="moved" />
          <feTurbulence type="fractalNoise" baseFrequency="2.4" numOctaves={1} seed={8} result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.8 1.35" result="grainAlpha" />
          <feComposite in="moved" in2="grainAlpha" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#${id})`} fill="none" stroke="#3b3c40" strokeLinecap="round" strokeLinejoin="round">
        <path d="M1.2 2.4 C 22 1.1, 48 2.9, 74 1.6 S 96 2.2, 98.7 1.3 C 98.1 24, 99.2 52, 98.4 76 S 98.9 95, 98.6 98.8 C 76 98.1, 51 99.3, 26 98.4 S 6 98.9, 1.5 98.5 C 2.1 75, 0.8 49, 1.7 24 S 1 6, 1.2 2.4 Z" strokeWidth="1.1" opacity="0.9" vectorEffect="non-scaling-stroke" />
        <path d="M-0.8 1.9 C 28 3.1, 63 0.6, 100.6 2.6 M 99.4 -0.6 C 98.4 33, 100 67, 98 100.8 M 101 99.2 C 70 98.6, 33 100, -0.6 98.9 M 0.9 101 C 1.6 66, 0.2 34, 2 -0.4" strokeWidth="0.8" opacity="0.5" vectorEffect="non-scaling-stroke" />
        <path d="M3 3.4 C 36 2.4, 70 3.6, 96.8 2.9 M 97.6 5 C 97.3 40, 98.2 72, 97.4 96.4" strokeWidth="0.6" opacity="0.3" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

/* ───────── 우편 소인 도장 (기획서 6-3, 2026-12-08) ───────── */

const EN_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** 기사 제목 줄 오른쪽 끝에 찍히는 와인색 소인: 바깥 원 · 안쪽 원 · 물결 4줄, 직접 쓴 문구와 그날 날짜 */
export function Postmark({ label, iso, no }: { label: string; iso: string; no: string }) {
  const id = `pm${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [y, m, d] = iso.split('-').map(Number);
  return (
    <svg className="postmark" viewBox="0 0 150 90" aria-hidden="true" focusable="false">
      <defs>
        <filter id={`${id}-ink`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves={2} seed={5} result="wob" />
          <feDisplacementMap in="SourceGraphic" in2="wob" scale={1.6} xChannelSelector="R" yChannelSelector="G" result="moved" />
          <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves={2} seed={11} result="grain" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.55" result="grainA" />
          <feComposite in="moved" in2="grainA" operator="in" />
        </filter>
        <path id={`${id}-top`} d="M15 45 A30 30 0 0 1 75 45" />
        <path id={`${id}-bottom`} d="M13 45 A32 32 0 0 0 77 45" />
      </defs>
      <g filter={`url(#${id}-ink)`} fill="none" stroke="currentColor" strokeLinecap="round">
        <circle cx="45" cy="45" r="40" strokeWidth="2.4" />
        <circle cx="45" cy="45" r="25" strokeWidth="1.1" />
        <path d="M88 27 q 7.5 -5 15 0 t 15 0 t 15 0 t 15 0" strokeWidth="2" />
        <path d="M86 39 q 7.5 -5 15 0 t 15 0 t 15 0 t 15 0" strokeWidth="2" />
        <path d="M86 51 q 7.5 -5 15 0 t 15 0 t 15 0 t 15 0" strokeWidth="2" />
        <path d="M88 63 q 7.5 -5 15 0 t 15 0 t 15 0 t 15 0" strokeWidth="2" />
        <g className="postmark__type" fill="currentColor" stroke="none">
          <text fontSize="8.4" letterSpacing="1.6"><textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">URIDURI POST</textPath></text>
          <text fontSize="7.6" letterSpacing="1.4" dominantBaseline="hanging"><textPath href={`#${id}-bottom`} startOffset="50%" textAnchor="middle">★ No.{no} ★</textPath></text>
          <text className="postmark__label" x="45" y="43" fontSize="11" textAnchor="middle">{label}</text>
          <text x="45" y="55" fontSize="7.6" letterSpacing="0.6" textAnchor="middle">{EN_MON[m - 1]} {d} {y}</text>
        </g>
      </g>
    </svg>
  );
}

/* ───────── 발행한 기사 글 ───────── */

const LONG_PRESS_MS = 500;
/** 이 안에서 시작한 누르기는 꾹 누르기 메뉴를 열지 않는다 */
const NO_PRESS = 'button, a, input, textarea, select, label';

export function NewsArticle({ r, me, self, partner, printing, canPick, onChanged, onEdit, onDelete, big = false }: {
  r: Receipt;
  me: string;
  /** 내 닉네임·성별 — 답글 칸 맨 앞 알약 */
  self?: Member;
  partner?: Member;
  /** 방금 발행: 프린터에서 밀려 나온다 */
  printing?: boolean;
  /** 이번 주 기사 글이면 대표화면으로 지정하기 단추를 보인다 */
  canPick: boolean;
  /** 찜·반응·대표 지정을 저장한 뒤 */
  onChanged: () => void | Promise<void>;
  /** 내 기사 글을 꾹 누르면 나오는 메뉴: 수정하기 · 삭제하기 (둘 다 없으면 메뉴도 없다) */
  onEdit?: () => void;
  onDelete?: () => void;
  /** 상세 화면: 제목을 h1로 */
  big?: boolean;
}) {
  const mine = r.authorId === me;
  const likedNow = r.likes.some((l) => l.userId === me);
  const [liked, setLiked] = useState(likedNow);
  useEffect(() => setLiked(likedNow), [likedNow]);
  const [picks, setPicks] = useState(r.picks);
  useEffect(() => setPicks(r.picks), [r.picks]);
  const [err, setErr] = useState('');
  const [replyOpen, setReplyOpen] = useState(false);
  const [stampOpen, setStampOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // 반응을 남길 수 있는 사람 = 작성자가 아닌 사람(상대)
  const reactor = mine ? partner?.id : me;
  const stamp = r.stamps.find((s) => s.by === reactor);

  const like = async () => {
    setLiked(!liked);
    try { await backend.toggleLike(r.id); await onChanged(); } catch { setLiked(liked); setErr('찜하지 못했어요. 다시 눌러 주세요.'); }
  };
  const pick = async () => {
    const prev = picks;
    setPicks(prev.some((p) => p.userId === me) ? prev.filter((p) => p.userId !== me) : [...prev, { userId: me, at: Date.now() }]);
    try { await backend.togglePick(r.id); await onChanged(); } catch { setPicks(prev); setErr('저장하지 못했어요. 다시 눌러 주세요.'); }
  };
  // 도장 모양은 우편 소인 하나로 정했다 (2026-12-08). 저장 모양 칸은 예전 자료와 맞추려고 'circle'로 둔다
  const saveStamp = async (next: { label: string } | null) => {
    setErr('');
    try {
      if (next) {
        await backend.setStamp(r.id, { shape: 'circle', label: next.label, rot: -7, x: 0, y: 0 });
        setPressed(true);
      } else await backend.removeStamp(r.id);
      setStampOpen(false);
      await onChanged();
    } catch {
      setErr('도장을 찍지 못했어요. 다시 눌러 주세요.');
    }
  };

  // ── 꾹 누르기 (내 기사 글만, 0.5초) → 수정하기 · 삭제하기 ──
  const hasMenu = mine && !!(onEdit || onDelete);
  const pressHandlers = useLongPress(hasMenu, () => setMenuOpen(true));

  const Title = big ? 'h1' : 'h2';
  const body = (
    <article className={`art${hasMenu ? ' art--pressable' : ''}`} aria-label={`${r.author}의 기사 글 No.${r.no}`} {...pressHandlers}>
      <Dateline iso={r.date} no={r.no} />
      <figure className="art__hero">
        <PencilFrame />
        <div className="art__photo">{r.photo.src ? <img src={r.photo.src} alt={r.photo.label} draggable={false} /> : <span className="art__noimg" role="img" aria-label={r.photo.label} />}</div>
      </figure>
      <div className="art__titlerow">
        <Title className="art__title">{r.memo}</Title>
        {stamp && (
          mine ? (
            <span className="art__postmark" role="img" aria-label={`${stamp.byName ?? partner?.nickname ?? '상대'}의 소인 도장: ${stamp.label}, ${longKo(r.date)}`}>
              <Postmark label={stamp.label} iso={r.date} no={r.no} />
            </span>
          ) : (
            <button
              type="button"
              className={`art__postmark${pressed ? ' is-pressing' : ''}`}
              aria-label={`내 도장: ${stamp.label}, 바꾸기`}
              onClick={() => setStampOpen(true)}
              onAnimationEnd={() => setPressed(false)}
            >
              <Postmark label={stamp.label} iso={r.date} no={r.no} />
            </button>
          )
        )}
      </div>
      {r.body && <p className="art__body">{r.body}</p>}

      <Reaction r={r} me={me} mine={mine} self={self} partner={partner} open={replyOpen} setOpen={setReplyOpen} onStamp={() => setStampOpen(true)} onChanged={onChanged} />

      {/* 맨 아래 줄: 왼쪽 글쓴이 · 오른쪽 찜 하트(상대 기사 글이면 말풍선도) */}
      <div className="art__authorrow">
        <p className="art__author"><span className="sr-only">글 </span>{r.author}</p>
        <div className="art__acts">
          <button type="button" className="art__icon" aria-pressed={liked} aria-label="찜하기" onClick={like}>
            <HeartGlyph filled={liked} />
          </button>
          {!mine && (
            <button type="button" className="art__icon" aria-label="답글 달기" aria-expanded={replyOpen} onClick={() => setReplyOpen(!replyOpen)}>
              <BubbleGlyph />
            </button>
          )}
        </div>
      </div>

      {canPick && <PickButton state={pickState(picks, me, partner?.id)} self={self} partner={partner} onPress={pick} />}
      {err && <p className="art__err" role="alert">{err}</p>}
      {stampOpen && <StampSheet current={stamp} onClose={() => setStampOpen(false)} onSave={saveStamp} />}
      {menuOpen && (
        <ArticleMenu
          onClose={() => setMenuOpen(false)}
          onEdit={onEdit && (() => { setMenuOpen(false); onEdit(); })}
          onDelete={onDelete && (() => { setMenuOpen(false); onDelete(); })}
        />
      )}
    </article>
  );
  if (!printing) return body;
  // 발행 직후: 기사 글이 위에서 "밀고 → 멈춤"을 되풀이하며 밀려 내려온다. 프린터 막대·흰 종이는 없다 (캔버스 2026-12-09)
  return (
    <div className="dart-print">
      <div className="anim-unroll">{body}</div>
    </div>
  );
}

/** 꾹 누르기 (0.5초) · 오른쪽 클릭 · 키보드(Enter·메뉴 키·Shift+F10)로 메뉴 열기. 기사 글과 내 답글에 쓴다 */
function useLongPress(enabled: boolean, onOpen: () => void) {
  const pressTimer = useRef<number>();
  const pressStart = useRef<{ x: number; y: number }>();
  const pressEnd = () => window.clearTimeout(pressTimer.current);
  useEffect(() => pressEnd, []);
  if (!enabled) return {};
  return {
    tabIndex: 0,
    'aria-haspopup': 'menu' as const,
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.target instanceof Element && e.target.closest(NO_PRESS)) return;
      pressEnd();
      pressStart.current = { x: e.clientX, y: e.clientY };
      pressTimer.current = window.setTimeout(onOpen, LONG_PRESS_MS);
    },
    // 손가락이 움직이면(스크롤·밀기) 꾹 누르기가 아니다
    onPointerMove: (e: ReactPointerEvent) => {
      const st = pressStart.current;
      if (st && Math.abs(e.clientX - st.x) + Math.abs(e.clientY - st.y) > 8) pressEnd();
    },
    onPointerUp: pressEnd,
    onPointerLeave: pressEnd,
    onPointerCancel: pressEnd,
    onContextMenu: (e: ReactMouseEvent) => {
      if (e.target instanceof Element && e.target.closest(NO_PRESS)) return;
      e.preventDefault();
      e.stopPropagation();
      pressEnd();
      onOpen();
    },
    onKeyDown: (e: ReactKeyboardEvent) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); onOpen(); }
    },
  };
}

/** 꾹 누르기 메뉴: 화면 가운데 판 하나에 수정하기 · 삭제하기 (기획서 6-1, 2026-12-09 아래 → 가운데) */
function ArticleMenu({ onClose, onEdit, onDelete, label = '기사 글 메뉴' }: { onClose: () => void; onEdit?: () => void; onDelete?: () => void; label?: string }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Tab') return;
      const items = [...(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLElement);
      const back = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey);
      items[(i + (back ? -1 : 1) + items.length) % items.length].focus();
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); opener?.focus?.(); };
  }, []);
  return createPortal(
    <div className="art-menu">
      <button type="button" className="art-menu__scrim" aria-label="메뉴 닫기" tabIndex={-1} onClick={onClose} />
      <div ref={panel} className="art-menu__panel" role="menu" aria-label={label}>
        {onEdit && <button type="button" role="menuitem" className="art-menu__item" onClick={onEdit}>수정하기</button>}
        {onDelete && <button type="button" role="menuitem" className="art-menu__item art-menu__item--danger" onClick={onDelete}>삭제하기</button>}
      </div>
    </div>,
    document.body,
  );
}

/** 지우기 시트: 알약 두 개(그대로 두기 · 빨간 지우기). 실패 안내 자리를 늘 잡아 두어 시트 높이가 같다 (기획서 6-1) */
export function DeleteSheet({ deleting, failed, onKeep, onDelete }: { deleting: boolean; failed: boolean; onKeep: () => void; onDelete: () => void }) {
  return (
    <Sheet title="이 기사 글을 지울까요?" onClose={onKeep}>
      <p className="del-sheet__note">사진과 반응도 함께 지워지고 되돌릴 수 없어요.</p>
      <div className="del-sheet__slot">{failed && <p className="del-sheet__err" role="alert">지우지 못했어요. 다시 시도해 주세요.</p>}</div>
      <div className="del-sheet__btns">
        <button type="button" className="del-sheet__pill" onClick={onKeep}>그대로 두기</button>
        <button type="button" className="del-sheet__pill del-sheet__pill--danger" disabled={deleting} aria-busy={deleting} onClick={onDelete}>
          {deleting ? '지우는 중…' : '지우기'}
        </button>
      </div>
    </Sheet>
  );
}

/** 대표화면으로 지정하기 (기획서 6-4 표) — 주 행동이 아니라 테두리 알약.
 * 단추 아래 두 사람 닉네임 알약: 누른 사람은 알약 색으로 채우고, 안 누른 사람은 빈 테두리 (2026-12-09 사용자 요청) */
function PickButton({ state, self, partner, onPress }: { state: ReturnType<typeof pickState>; self?: Member; partner?: Member; onPress: () => void }) {
  const partnerName = partner?.nickname ?? '상대';
  const mineOn = state === 'mine' || state === 'both';
  const theirsOn = state === 'theirs' || state === 'both';
  return (
    <div className="art__pick">
      {state === 'theirs' && <p className="art__pick-note">{iGa(partnerName)} 대표로 고르고 싶어 해요</p>}
      <button
        type="button"
        className="art__pick-btn"
        aria-pressed={mineOn}
        onClick={onPress}
      >
        {state === 'both' ? '대표화면 취소하기' : state === 'mine' ? '상대 확인을 기다려요' : '대표화면으로 지정하기'}
      </button>
      <ul className="art__pick-who" aria-label="대표로 고른 사람">
        <PickWho name={self?.nickname ?? '나'} gender={self?.gender} on={mineOn} />
        <PickWho name={partnerName} gender={partner?.gender} on={theirsOn} />
      </ul>
    </div>
  );
}

function PickWho({ name, gender, on }: { name: string; gender?: Gender; on: boolean }) {
  return (
    <li className={on ? undefined : 'art__pick-off'}>
      {on ? <NickPill name={name} gender={gender} /> : <span className="nick-pill">{name}</span>}
      <span className="sr-only">{on ? ' 골랐어요' : ' 아직 안 골랐어요'}</span>
    </li>
  );
}

/* ───────── 반응 칸 (기획서 6-3) ───────── */

function Reaction({ r, me, mine, self, partner, open, setOpen, onStamp, onChanged }: {
  r: Receipt; me: string; mine: boolean; self?: Member; partner?: Member;
  /** 말풍선으로 연 답글 칸 */
  open: boolean; setOpen: (v: boolean) => void;
  onStamp: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const reactor = mine ? partner?.id : me;
  const reply = r.replies.find((x) => x.by === reactor);
  const [draft, setDraft] = useState(reply?.text ?? '');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const errId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const replyPress = useLongPress(!mine && !!reply, () => setMenuOpen(true));
  const formRef = useRef<HTMLDivElement>(null);
  // 고치는 중에 답글 칸 바깥 아무 데나 누르면 그대로 둔다 (2026-12-09 사용자 요청, 예전 '그대로 두기' 단추).
  // 그 누름은 닫기로만 쓰고, 뒤에 생기는 클릭(빈 곳이면 새 기사 글 틀 열기 등)은 막는다
  useEffect(() => {
    if (!editing) return;
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && formRef.current?.contains(e.target)) return;
      if (e.target instanceof Element && e.target.closest('.art-menu, [role="dialog"]')) return;
      setEditing(false);
      setFailed(false);
      setDraft(reply?.text ?? '');
      const swallow = (ev: MouseEvent) => { ev.preventDefault(); ev.stopPropagation(); };
      document.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => document.removeEventListener('click', swallow, { capture: true }), 400);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [editing, reply?.text]);
  useEffect(() => { if (!editing && !open) setDraft(reply?.text ?? ''); }, [reply?.text, editing, open]);
  // 이미 단 답글이 있으면 말풍선은 고치기를 연다
  useEffect(() => { if (open && reply) { setEditing(true); setOpen(false); } }, [open, reply, setOpen]);

  const saveReply = async (text: string) => {
    setSaving(true);
    setFailed(false);
    try {
      await backend.setReply(r.id, text);
      setEditing(false);
      setOpen(false);
      await onChanged();
    } catch {
      setFailed(true); // 적은 답글은 칸에 그대로
    } finally {
      setSaving(false);
    }
  };

  if (mine) {
    // 작성자 화면: 상대가 남긴 것만 보인다 (도장은 제목 줄에). 답글이 없으면 반응 칸 자체를 그리지 않는다 (2026-12-09 사용자 요청)
    if (!reply) return null;
    return (
      <section className="art__react" aria-label="반응">
        <ReplyLine name={reply.byName} gender={reply.gender} text={reply.text} at={reply.at} />
      </section>
    );
  }

  const showForm = editing || (open && !reply) || failed;
  if (!showForm && !reply) return null; // 말풍선을 누르기 전에는 반응 칸이 접혀 있다
  const ok = isValidText(draft, LIMITS.reply) && !saving;
  return (
    <section className="art__react" aria-label="반응">
      {showForm ? (
        <div ref={formRef} className={`art__reply-form${failed ? ' is-failed' : ''}${editing ? ' is-editing' : ''}`}>
          <div className="art__reply-row">
            <span className="art__reply-pill"><NickPill name={self?.nickname ?? '나'} gender={self?.gender} /></span>
            <div className="art__reply-field">
              <AutoText
                className="art__reply-input"
                value={draft}
                onChange={(v) => { setDraft(v); }}
                label={`${self?.nickname ?? '나'}의 답글`}
                placeholder="한마디 남기기"
                maxLength={LIMITS.reply}
                describedBy={failed ? errId : undefined}
                autoFocus={open || editing}
              />
              {editing && draft && (
                <button
                  type="button"
                  className="art__reply-clear"
                  aria-label="적은 내용 지우기"
                  onClick={() => { setDraft(''); formRef.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus(); }}
                >
                  <ClearGlyph />
                </button>
              )}
              {failed && (
                <>
                  <WarnGlyph />
                  <p id={errId} className="sr-only" role="alert">답글을 남기지 못했어요. 다시 눌러 주세요.</p>
                </>
              )}
            </div>
            <div className="art__acts">
              <button type="button" className="art__icon" aria-label="도장 찍기" onClick={onStamp}><StampGlyph /></button>
              <button
                type="button"
                className={`art__icon art__send${failed && !saving ? ' is-shaking' : ''}`}
                aria-label={failed ? '다시 남기기' : '남기기'}
                disabled={!ok}
                aria-busy={saving}
                onClick={() => void saveReply(draft)}
              >
                <SendGlyph />
              </button>
            </div>
          </div>
          <div className="art__reply-bar">
            <span className="art__count" aria-hidden="true">{countChars(draft)}/{LIMITS.reply}</span>
          </div>
        </div>
      ) : (
        reply && (
          <div className="art__reply-wrap art--pressable" aria-label="내 답글. 꾹 누르면 수정·삭제" {...replyPress}>
            <ReplyLine name={reply.byName} gender={reply.gender} text={reply.text} at={reply.at} />
          </div>
        )
      )}
      {menuOpen && (
        <ArticleMenu
          label="답글 메뉴"
          onClose={() => setMenuOpen(false)}
          onEdit={() => { setMenuOpen(false); setEditing(true); }}
          onDelete={() => { setMenuOpen(false); void saveReply(''); }}
        />
      )}
    </section>
  );
}

/** 답글 한 줄 (2026-12-09): 닉네임 알약 · 남긴 시간, 다음 줄에 답글 */
function ReplyLine({ name, gender, text, at }: { name: string; gender?: Gender; text: string; at?: number }) {
  const time = at ? new Date(at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <p className="art__reply">
      <span className="art__reply-head">
        <NickPill name={name} gender={gender} />
        {time && <time dateTime={new Date(at!).toISOString()}>{time}</time>}
        <span className="sr-only">의 답글: </span>
      </span>
      <span className="art__reply-text">{text}</span>
    </p>
  );
}

/** 도장 찍기: 모양은 우편 소인 하나라 고르지 않고 문구(최대 6자)만. 예시 문구는 접었다 펴는 목록 (2026-12-08) */
export function StampSheet({ current, onClose, onSave }: {
  current?: StampMark;
  onClose: () => void;
  onSave: (v: { label: string } | null) => void;
}) {
  const [label, setLabel] = useState(current?.label ?? '');
  const ok = isValidText(label, STAMP_MAX);
  return (
    <Sheet title="도장 찍기" onClose={onClose} className="stamp-sheet">
      <label className="stamp-sheet__label" htmlFor="stamp-label">문구</label>
      <div className="stamp-sheet__row">
        <input
          id="stamp-label"
          className="stamp-sheet__input"
          autoComplete="off"
          placeholder="예: 또 가자!"
          value={label}
          onChange={(e) => setLabel(clip(e.target.value, STAMP_MAX))}
          onKeyDown={(e) => { if (e.key !== 'Enter') return; e.preventDefault(); /* 시트가 닫히며 답글 칸에 줄바꿈이 들어가지 않게 */ if (ok) onSave({ label: label.trim() }); }}
        />
        <span className="art__count" aria-hidden="true">{countChars(label)}/{STAMP_MAX}</span>
      </div>
      <details className="stamp-sheet__ex">
        <summary>문구 예시 보기</summary>
        <div className="stamp-sheet__chips">
          {STAMP_EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="art__line-pill" aria-pressed={label === ex} onClick={() => setLabel(ex)}>{ex}</button>
          ))}
        </div>
      </details>
      <button type="button" className="news-primary stamp-sheet__go" disabled={!ok} onClick={() => onSave({ label: label.trim() })}>
        {current ? '도장 다시 찍기' : '도장 찍기'}
      </button>
      {current && <button type="button" className="art__textbtn stamp-sheet__remove" onClick={() => onSave(null)}>내 도장 지우기</button>}
    </Sheet>
  );
}

/* ───────── 쓰는 중인 기사 글 ───────── */

export type DraftInput = { memo: string; body: string; fiveW?: FiveW; photo?: PreparedPhoto };

export function DraftArticle({ iso, roomId, me, partnerName, canPublish, sending, failed, onPublish, onClose, editing }: {
  iso: string;
  roomId: string;
  me: string;
  /** (예전 바이라인용, 지금은 쓰지 않는다) */
  author?: string;
  dplus?: number;
  /** 육하원칙 '누구랑' 미리 채우기 */
  partnerName?: string;
  /** 오늘 이후 날짜면 false — 써서 저장만 하고 발행은 그날부터 */
  canPublish: boolean;
  sending: boolean;
  failed: false | 'alone' | 'error';
  onPublish: (input: DraftInput) => void;
  onClose: () => void;
  /** 발행한 기사 글 고치기 (사진은 바꿀 때만) */
  editing?: { no: string; memo: string; body?: string; fiveW?: FiveW; photoSrc?: string };
}) {
  const [d, setD] = useState<Draft>(() =>
    editing ? { memo: editing.memo, body: editing.body ?? '', fiveW: editing.fiveW ?? {}, mode: 'free' } : loadDraft(roomId, me, iso),
  );
  // 쓰는 대로 이 기기에 남긴다 (고치는 중에는 남기지 않는다)
  useEffect(() => { if (!editing) saveDraft(roomId, me, iso, d); }, [d, editing, roomId, me, iso]);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  const [photo, setPhoto] = useState<{ prepared: PreparedPhoto; src: string }>();
  const [preparing, setPreparing] = useState(false);
  const [photoErr, setPhotoErr] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.src); }, [photo]);
  // 틀이 열리면 보이게만 하고, 커서는 어느 칸에도 두지 않는다 (기획서 6-1)
  const rootRef = useRef<HTMLElement>(null);
  useEffect(() => { rootRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, []);

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setPreparing(true);
    setPhotoErr(false);
    try {
      const prepared = await preparePhoto(f);
      setPhoto({ prepared, src: URL.createObjectURL(prepared.blob) });
    } catch {
      setPhotoErr(true);
    } finally {
      setPreparing(false);
    }
  };

  const hasPhoto = !!photo || !!editing?.photoSrc;
  const ready = canPublish && hasPhoto && isValidText(d.memo, LIMITS.memo) && !sending && !preparing;
  const publish = () => {
    if (!ready) return;
    onPublish({ memo: d.memo, body: d.body, fiveW: hasFiveW(d.fiveW) ? d.fiveW : undefined, photo: photo?.prepared });
  };
  const shownSrc = photo?.src ?? editing?.photoSrc;

  return (
    <article ref={rootRef} className="art art--draft" aria-label={editing ? '기사 글 고치기' : '새 기사 글 쓰기'}>
      <Dateline iso={iso} no={editing?.no ?? '—'} />

      <input ref={fileRef} type="file" accept="image/*,.heic,.heif" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} />
      <figure className="art__hero">
        <PencilFrame />
        <button
          type="button"
          className="art__pick-photo"
          aria-label={shownSrc ? '사진 바꾸기' : '사진 고르기'}
          aria-busy={preparing}
          disabled={preparing || sending}
          onClick={() => fileRef.current?.click()}
        >
          {shownSrc ? <img src={shownSrc} alt="" /> : <CameraGlyph />}
        </button>
      </figure>
      {photoErr && <p className="art__err" role="alert">이 사진은 열 수 없어요. 다른 사진을 골라 주세요.</p>}

      <div className="art__titlerow art__titlerow--draft">
        <label className="sr-only" htmlFor={`draft-memo-${iso}`}>기사 제목 (최대 {LIMITS.memo}자)</label>
        <AutoTitle id={`draft-memo-${iso}`} value={d.memo} onChange={(memo) => set({ memo })} />
        <p className="art__count art__count--title" aria-hidden="true">{countChars(d.memo)}/{LIMITS.memo}</p>
      </div>

      <ContentField
        iso={iso}
        partnerName={partnerName}
        draft={d}
        onChange={set}
      />

      {failed && (
        <p className="art__err" role="alert">
          {failed === 'alone' ? '상대가 방에 들어오면 발행할 수 있어요. 쓴 내용은 그대로 남아요.' : '발행하지 못했어요. 쓴 내용은 그대로 있어요. 다시 눌러 주세요.'}
        </p>
      )}
      {/* 발행 · 닫기 알약 두 개를 나란히 (캔버스 2026-12-08) */}
      <div className="art__bar">
        <button type="button" className="news-primary art__bar-btn" disabled={!ready} aria-busy={sending} onClick={publish}>
          {sending ? (editing ? '저장하는 중…' : '발행하는 중…') : editing ? '고친 내용 저장' : canPublish ? '발행' : '발행은 그날부터'}
        </button>
        <button type="button" className="art__bar-btn art__bar-btn--line" onClick={onClose} disabled={sending}>{editing ? '그대로 두기' : '닫기'}</button>
      </div>
    </article>
  );
}

/** 제목 칸: 한 줄처럼 보이되 길면 줄을 바꿔 보여 준다 (Enter는 막는다) */
function AutoTitle({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return (
    <textarea
      id={id}
      ref={ref}
      rows={1}
      className="art__title art__title-input"
      autoComplete="off"
      placeholder="기사 제목"
      value={value}
      onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
      onChange={(e) => onChange(clip(e.target.value.replace(/\n/g, ' '), LIMITS.memo))}
    />
  );
}

/** 내용 칸: 자유 입력 ↔ 기사 틀(육하원칙) 6칸 (기획서 6-2). 단추 이름은 '기사 틀', 열리면 '만들기' (2026-12-10) */
function ContentField({ iso, partnerName, draft, onChange }: {
  iso: string;
  partnerName?: string;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
}) {
  const fiveW = draft.mode === 'fiveW';
  const [ask, setAsk] = useState<string | null>(null); // 덮어쓰기 전에 묻기
  const open = () => {
    // 처음 열 때 언제·누구랑을 미리 채운다 (이미 쓴 칸은 그대로)
    const pre = prefillFiveW(iso, new Date().getHours(), partnerName);
    onChange({ mode: 'fiveW', fiveW: { ...pre, ...Object.fromEntries(Object.entries(draft.fiveW).filter(([, v]) => v?.trim())) } });
  };
  // 6칸이 열리면 같은 자리 단추가 '만들기'가 된다 (2026-12-10 사용자 요청, 예전 아래 '기사로 만들기' 단추).
  // 채운 칸이 없으면 초안 없이 자유 입력으로 돌아간다
  const make = () => {
    const text = composeArticle(draft.fiveW, Date.now() % 3);
    if (!text) { onChange({ mode: 'free' }); return; }
    if (draft.body.trim()) { setAsk(text); return; }
    onChange({ body: clip(text, LIMITS.body), mode: 'free' });
  };
  return (
    <div className={`art__content${fiveW ? ' is-fivew' : ''}`}>
      {fiveW ? (
        <div className="fivew" id={`fivew-${iso}`}>
          {FIVE_W_FIELDS.map((f) => (
            <label key={f.key} className="fivew__row">
              <span className="fivew__label">{f.label}</span>
              <input
                className="fivew__input"
                autoComplete="off"
                placeholder={f.placeholder}
                value={draft.fiveW[f.key] ?? ''}
                onChange={(e) => onChange({ fiveW: { ...draft.fiveW, [f.key]: clip(e.target.value, 40) } })}
              />
            </label>
          ))}
          {ask && (
            <div className="fivew__ask" role="group" aria-label="이미 쓴 내용을 바꿀까요?">
              <p>이미 쓴 내용을 이 초안으로 바꿀까요?</p>
              <button type="button" className="art__line-pill" onClick={() => { onChange({ body: clip(ask, LIMITS.body), mode: 'free' }); setAsk(null); }}>바꾸기</button>
              <button type="button" className="art__textbtn" onClick={() => setAsk(null)}>그대로 두기</button>
            </div>
          )}
        </div>
      ) : (
        <AutoText className="art__body art__body-input" value={draft.body} onChange={(body) => onChange({ body })} label="내용" placeholder="기록할 내용을 적어주세요" maxLength={LIMITS.body} />
      )}
      <div className="art__content-foot">
        {fiveW ? (
          <button type="button" className="art__fivew-btn is-on" disabled={!!ask} onClick={make}>만들기</button>
        ) : (
          <button type="button" className="art__fivew-btn" onClick={open}>기사 틀</button>
        )}
      </div>
    </div>
  );
}
