// v7 공통 부품 — 시안 design/uriduri/ui/src/components/ui.tsx를 옮긴 것.
// 바뀐 점: 화면 이동은 useNav(주소), Photo는 실제 사진(src)을 보여 준다, Sheet는 끌어내려 닫을 수 있다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { todayIso } from '../../lib/dates';
import { settingsBack, useNav } from './nav';

/* ---------- 아이콘: 22px 선 아이콘, 굵기 1.7 ---------- */
const PATHS: Record<string, ReactNode> = {
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
    </>
  ),
  home: <path d="M4 10.5 12 4l8 6.5V20h-5.5v-5.5h-5V20H4z" />,
  diary: (
    <>
      <path d="M6 3.5h11.5a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 6 3.5Z" />
      <path d="M8.5 3.5v17M11.5 8.5h4" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z" />,
  reply: <path d="M20 12.5a7.5 7.5 0 0 1-11 6.6L4.5 20l1-4A7.5 7.5 0 1 1 20 12.5Z" />,
  more: (
    <>
      <circle cx="6" cy="12" r="0.6" />
      <circle cx="12" cy="12" r="0.6" />
      <circle cx="18" cy="12" r="0.6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  camera: (
    <>
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  eyeOff: <path d="M3.5 10.5c2 3 5 4.7 8.5 4.7s6.500-1.700 8.500-4.700M12 15.200V18.500M6.800 13.800 5 16.600M17.200 13.800 19 16.600" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

export function Icon({ name, size = 22, filled = false }: { name: string; size?: number; filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'more' ? 2.6 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

/* ---------- 사진: 있으면 사진, 없거나 못 불렀으면 photo-empty 자리 (핸드오프 7장 "못 불렀을 때" 제안) ---------- */
export function Photo({ src, label, className = '' }: { src?: string; label?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);
  return (
    <span className={`${className.includes('absolute') ? '' : 'relative'} block overflow-hidden bg-photo-empty ${className}`}>
      {src && !broken ? (
        <img src={src} alt={label ?? ''} onError={() => setBroken(true)} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        label && <span role="img" aria-label={label} className="absolute inset-0" />
      )}
    </span>
  );
}

/* ---------- 제호 줄 ---------- */
export function Masthead({ title, left, right, line = true }: { title: string; left?: ReactNode; right?: ReactNode; line?: boolean }) {
  return (
    <header className="relative shrink-0">
      <div className="relative flex items-center justify-center px-4 pt-3.5 pb-3">
        {left && <div className="absolute top-1/2 left-1 -translate-y-1/2">{left}</div>}
        <h1 lang="en" translate="no" className="m-0 font-masthead text-masthead font-bold outline-none">
          {title}
        </h1>
        {right && <div className="absolute top-1/2 right-1 -translate-y-1/2">{right}</div>}
      </div>
      {line && <div className="mx-4 border-t border-ink" />}
    </header>
  );
}

/** 홈 · 캘린더 · Dear Diary가 함께 쓰는 위쪽 틀 (2026-12-16 대표 요청): 제호 줄 → 선 → 44px 한 줄. 화면마다 이름과 이 줄의 내용만 다르다 */
export function MainHeader({ title, children }: { title: string; children: ReactNode }) {
  const nav = useNav();
  return (
    <>
      <Masthead title={title} right={<IconButton icon="gear" label="설정" onClick={() => settingsBack.open(nav)} />} />
      <div className="relative flex h-11 shrink-0 items-center">{children}</div>
    </>
  );
}

export function IconButton({ icon, label, onClick, filled }: { icon: string; label: string; onClick?: () => void; filled?: boolean }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-11 cursor-pointer items-center justify-center">
      <Icon name={icon} filled={filled} />
    </button>
  );
}

export function Dateline({ text }: { text: string }) {
  return (
    <p lang="en" className="m-0 px-4 py-2 text-meta font-semibold tracking-[0.08em]">
      {text}
    </p>
  );
}

/* ---------- 하단 메뉴: 캘린더 · 홈 · Dear Diary ---------- */
export type MainTab = 'calendar' | 'home' | 'diary';
export function BottomNav({ active }: { active: MainTab }) {
  const nav = useNav();
  const items: { id: MainTab; label: string; en?: boolean }[] = [
    { id: 'calendar', label: '캘린더' },
    { id: 'home', label: '홈' },
    { id: 'diary', label: 'Dear Diary', en: true },
  ];
  const go = (id: MainTab) => {
    if (id === 'calendar') nav({ name: 'calendar' });
    else if (id === 'home') nav({ name: 'news' });
    else nav({ name: 'diaryDay', date: todayIso() });
  };
  return (
    <nav aria-label="주 메뉴" className="absolute bottom-[calc(28px+env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-full bg-ink p-1.5">
      {items.map((it) => {
        const on = it.id === active;
        return (
          <button
            key={it.id}
            type="button"
            aria-label={it.label}
            lang={it.en ? 'en' : undefined}
            aria-current={on ? 'page' : undefined}
            onClick={() => go(it.id)}
            className={`flex h-12 cursor-pointer items-center justify-center rounded-full focus-visible:outline-paper ${on ? 'w-16 bg-paper text-ink' : 'w-12 text-paper'}`}
          >
            <Icon name={it.id} />
          </button>
        );
      })}
    </nav>
  );
}
export const NAV_CLEARANCE = 'pb-[112px]';

/* ---------- 버튼 ---------- */
type BtnProps = { children: ReactNode; onClick?: () => void; disabled?: boolean; busy?: boolean; className?: string };
export function PrimaryButton({ children, onClick, disabled, busy, className = '' }: BtnProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-ink text-body font-semibold text-paper disabled:cursor-default disabled:opacity-35 ${className}`}
    >
      {children}
    </button>
  );
}
export function DangerButton({ children, onClick, disabled, busy }: BtnProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className="flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-seal text-body font-semibold text-card disabled:cursor-default disabled:bg-ink disabled:opacity-35"
    >
      {children}
    </button>
  );
}
export function SoftButton({ children, onClick, className = '' }: BtnProps) {
  return (
    <button type="button" onClick={onClick} className={`flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-paper-fill text-body font-semibold ${className}`}>
      {children}
    </button>
  );
}
export function TextButton({ children, onClick, className = '' }: BtnProps) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-11 cursor-pointer items-center text-label text-ink-soft ${className}`}>
      {children}
    </button>
  );
}

export function NamePill({ who, name }: { who?: 'female' | 'male'; name: string }) {
  return (
    <span className={`inline-flex h-[22px] items-center rounded-full px-2 text-label font-semibold ${who === 'male' ? 'bg-pill-blue' : 'bg-pill-pink'}`}>
      {name}
    </span>
  );
}

/** 상대가 새로 적은 것의 모서리 (2026-12-16 대표 요청) */
export function NewMark({ className = '' }: { className?: string }) {
  return (
    <span lang="en" className={`pointer-events-none inline-flex h-[15px] items-center rounded-full bg-ink px-1.5 text-[9px] leading-none font-bold text-paper ${className}`}>
      NEW
    </span>
  );
}

/* ---------- 떠 있는 판과 창 ---------- */
/* 판·창이 열리면 뒤 화면은 누르거나 키보드로 갈 수 없게(inert) 하고, 초점을 판·창으로 옮긴다. 닫히면 연 버튼으로 돌려준다. */
function useModal() {
  const ref = useRef<HTMLDivElement>(null);
  // 연 자리는 처음 그릴 때 적어 둔다 (안의 칸이 autoFocus로 먼저 포커스를 가져가도 닫을 때 돌아갈 곳을 잃지 않게)
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const box = ref.current;
    const parent = box?.parentElement;
    if (!box || !parent) return;
    const others = [...parent.children].filter((el) => el !== box && !el.hasAttribute('data-dim')) as HTMLElement[];
    others.forEach((el) => (el.inert = true));
    const before = opener;
    // 안의 칸이 먼저 포커스를 받았으면(autoFocus) 그대로 둔다
    if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
    return () => {
      others.forEach((el) => (el.inert = false));
      if (before && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}

export function Sheet({ label, onClose, children, top, className = '' }: { label: string; onClose: () => void; children: ReactNode; top?: number; className?: string }) {
  const ref = useModal();
  // 손잡이 자리에서 아래로 끌면 닫힌다 (지름길, 손잡이·뒤 막·Esc로도 닫힘)
  const [dy, setDy] = useState(0);
  const drag = useRef<{ y: number; id: number } | null>(null);
  return (
    <>
      <button type="button" data-dim tabIndex={-1} aria-label="닫기" onClick={onClose} className="anim-dim absolute inset-0 z-20 cursor-pointer" style={{ background: 'var(--dim)' }} />
      <div
        ref={ref}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`anim-sheet absolute right-0 bottom-0 left-0 z-30 flex flex-col rounded-t-sheet bg-card shadow-sheet outline-none ${className}`}
        style={{ ...(top !== undefined ? { top } : {}), ...(dy ? { transform: `translateY(${dy}px)` } : {}) }}
      >
        <button
          type="button"
          aria-label="판 닫기"
          onClick={onClose}
          onPointerDown={(e) => {
            drag.current = { y: e.clientY, id: e.pointerId };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (drag.current?.id === e.pointerId) setDy(Math.max(0, e.clientY - drag.current.y));
          }}
          onPointerUp={(e) => {
            if (drag.current?.id !== e.pointerId) return;
            const moved = e.clientY - drag.current.y;
            drag.current = null;
            setDy(0);
            if (moved > 80) {
              e.preventDefault();
              onClose();
            }
          }}
          onPointerCancel={() => {
            drag.current = null;
            setDy(0);
          }}
          className="flex h-11 shrink-0 cursor-pointer touch-none items-center justify-center"
        >
          <span className="h-1 w-9 rounded-full bg-ink-soft/70" />
        </button>
        {children}
      </div>
    </>
  );
}

/** 아래에서 올라오는 메뉴 (기록·답글·할 일) */
export function MenuSheet({ label, rows, onClose }: { label: string; rows: { label: string; onClick?: () => void; disabled?: boolean }[]; onClose: () => void }) {
  return (
    <Sheet label={label} onClose={onClose} className="pb-safe">
      <ul className="m-0 list-none px-4 py-0">
        {rows.map((r, i) => (
          <li key={r.label} className={i > 0 ? 'border-t border-line-soft' : ''}>
            <button type="button" disabled={r.disabled} onClick={r.onClick} className="flex h-14 w-full cursor-pointer items-center text-body font-semibold disabled:cursor-default disabled:opacity-35">
              {r.label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function Dialog({ title, children, error }: { title: string; children: ReactNode; error?: string }) {
  const ref = useModal();
  return (
    <>
      <div data-dim className="anim-dim absolute inset-0 z-20" style={{ background: 'var(--dim)' }} />
      <div
        ref={ref}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="anim-dialog absolute top-1/2 left-1/2 z-30 w-[326px] max-w-[calc(100%-32px)] -translate-x-1/2 -translate-y-1/2 rounded-sheet bg-card shadow-dialog outline-none"
      >
        <p className="m-0 px-4 py-6 text-center text-body font-semibold">{title}</p>
        {/* 실패 한 줄 (탈퇴 등). 자리를 미리 두고 글만 바꾼다 */}
        {error !== undefined && (
          <p role="alert" className={`m-0 px-4 text-center text-label text-seal-ink ${error ? '-mt-3 pb-3' : ''}`}>
            {error}
          </p>
        )}
        <div className="flex gap-2 px-4 pb-4">{children}</div>
      </div>
    </>
  );
}

export function Screen({ children, bg = 'bg-paper' }: { children: ReactNode; bg?: string }) {
  return <div className={`relative flex h-full flex-col frame-clip ${bg}`}>{children}</div>;
}

export function Busy({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`bg-paper-deep ${className}`} />;
}

/* 보이지 않는 알림 줄: 불러오는 중·올리는 중·올렸어요를 화면 읽기 프로그램에 알린다. 화면에 미리 두고 글만 바꾼다 */
export function Status({ text }: { text?: string }) {
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}

/* 아직 만들지 않은 v7 화면 자리: 제호만 (공통 10장 3번) */
export function PlaceholderScreen({ title, tab, right }: { title: string; tab?: MainTab; right?: ReactNode }) {
  return (
    <Screen>
      <Masthead title={title} right={right} />
      <main className={`min-h-0 flex-1 ${NAV_CLEARANCE}`} />
      {tab && <BottomNav active={tab} />}
    </Screen>
  );
}
