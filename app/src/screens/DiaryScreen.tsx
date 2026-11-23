import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Receipt } from '../data';
import { addDays, todayIso, type IsoDate } from '../lib/dates';
import { weekDays } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { BottomNav, DayCell, isWeekend, WEEKDAY_KO, weekdayOf, type DayEntry, type PaperTab } from '../components/paper';
import type { BoardData, Nav, Session } from '../App';
import './DiaryScreen.css';

/*
 * 주간 다이어리 (2026-11-23), 주소 /diary — 하루 한 장씩 왼쪽 → 오른쪽으로 넘겨 본다
 * - 넘기기: CSS scroll-snap(x mandatory, 페이지마다 start). 라이브러리 없음
 * - 처음에는 오늘 페이지. 요일 라벨 줄은 탭: 지금 보는 날 강조, 누르면 그 날로
 * - 이전/다음 단추(첫날·마지막 날에서는 비활성), 키보드 ← →
 * - 주의 끝: 양 끝에 "넘어가요" 빈 장을 하나씩 두고, 거기까지 밀면 지난주 마지막 날 / 다음 주 첫날로 바로 옮긴다
 *   (← → 키도 같은 동작. 단추로는 머리말의 "지난주 / 다음 주")
 * - 한 주의 시작(일요일/월요일)은 설정에서 고른다 (lib/weekStartPref.ts, 기기 안 저장)
 * - 페이지가 바뀌면 화면 읽기에 새 날짜를 알린다. 동작 줄이기 설정이면 넘김 애니메이션 없이 바로
 */

/** 11월 25일 수요일 */
const longLabel = (iso: IsoDate) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 ${WEEKDAY_KO[weekdayOf(iso)]}`;
};
/** 11.25 */
const shortDate = (iso: IsoDate) => {
  const [, m, d] = iso.split('-');
  return `${m}.${d}`;
};
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function DiaryScreen({ session, board, nav, onOpen, onRefresh }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  onOpen: (r: Receipt) => void;
  onRefresh: () => void;
}) {
  const me = session.user!.id;
  const today = todayIso();
  const [start] = useState(getWeekStart);
  const [anchor, setAnchor] = useState(today); // 보여 주는 주 안의 아무 날
  const days = useMemo(() => weekDays(anchor, start), [anchor, start]);
  const [idx, setIdx] = useState(() => Math.max(0, weekDays(today, start).indexOf(today)));
  const [announce, setAnnounce] = useState('');

  const loading = board.status === 'loading' && !board.records.length;
  const failed = board.status === 'error' && !board.records.length;
  const ready = !loading && !failed; // 넘기는 칸(scroller)이 화면에 있을 때만

  const scroller = useRef<HTMLDivElement>(null);
  const pages = useRef<(HTMLDivElement | null)[]>([]);
  const idxRef = useRef(idx);
  idxRef.current = idx;

  // 그 주의 글: 날짜별, 쓴 순서대로
  const byDate = useMemo(() => {
    const created = new Map(board.records.map((r) => [r.id, r.createdAt]));
    const map = new Map<IsoDate, Receipt[]>();
    for (const r of board.receipts) if (days.includes(r.date)) map.set(r.date, [...(map.get(r.date) ?? []), r]);
    for (const list of map.values()) list.sort((a, b) => (created.get(a.id) ?? 0) - (created.get(b.id) ?? 0));
    return map;
  }, [board.receipts, board.records, days]);
  const entriesOf = (iso: IsoDate): DayEntry[] =>
    (byDate.get(iso) ?? []).map((r) => ({
      id: r.id,
      text: r.memo,
      author: r.authorId === me ? 'me' : 'partner',
      authorName: r.author,
      photo: r.photo.src ? { src: r.photo.src, alt: r.photo.label } : undefined,
    }));
  const openEntry = (id: string) => {
    const r = board.receipts.find((x) => x.id === id);
    if (r) onOpen(r);
  };

  // 화면 위치: DOM에서 0번은 "지난주" 빈 장, 1 ~ 7번이 요일, 8번은 "다음 주" 빈 장
  const scrollToDay = (i: number, smooth: boolean) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: (i + 1) * el.clientWidth, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  };

  const goWeek = (dir: -1 | 1, land: 'first' | 'last') => {
    setAnchor(addDays(days[0], dir * 7));
    setIdx(land === 'first' ? 0 : 6);
  };
  const goDay = (i: number) => {
    if (i < 0) return goWeek(-1, 'last');
    if (i > 6) return goWeek(1, 'first');
    setIdx(i);
    scrollToDay(i, true);
  };

  // 주가 바뀌거나 처음 그릴 때: 애니메이션 없이 그 날 페이지로
  useLayoutEffect(() => {
    scrollToDay(idxRef.current, false);
  }, [days, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // 화면 폭이 바뀌어도 보던 페이지에 맞춘다 (두 페이지가 반씩 걸치지 않게)
  useEffect(() => {
    const el = scroller.current;
    if (!el || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(() => scrollToDay(idxRef.current, false));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // 손가락으로 민 뒤 멈추면: 어느 장에 멈췄는지 보고 날짜(또는 주)를 바꾼다
  const daysRef = useRef(days);
  daysRef.current = days;
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let timer = 0;
    const settle = () => {
      const p = Math.round(el.scrollLeft / el.clientWidth);
      if (p <= 0) {
        setAnchor(addDays(daysRef.current[0], -7));
        setIdx(6);
      } else if (p >= 8) {
        setAnchor(addDays(daysRef.current[0], 7));
        setIdx(0);
      } else if (p - 1 !== idxRef.current) {
        setIdx(p - 1);
      }
    };
    const hasScrollEnd = 'onscrollend' in window;
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 150);
    };
    if (hasScrollEnd) el.addEventListener('scrollend', settle);
    else el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener('scrollend', settle);
      el.removeEventListener('scroll', onScroll);
    };
  }, [ready]);

  // 지금 보는 장만 누를 수 있게 — 옆 장으로 탭 키가 넘어가지 않게 inert
  useEffect(() => {
    pages.current.forEach((p, i) => {
      if (!p) return;
      if (i === idx + 1) p.removeAttribute('inert');
      else p.setAttribute('inert', '');
    });
  }, [idx, days, ready]);

  // 첫날·마지막 날이 되어 초점이 있던 이전/다음 단추가 비활성되면, 초점을 반대쪽 단추로 옮긴다 (초점이 사라지지 않게)
  const prevBtn = useRef<HTMLButtonElement>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const pagerFocused = useRef(false);
  useEffect(() => {
    if (!pagerFocused.current) return;
    if (idx === 0 && document.activeElement !== nextBtn.current && (document.activeElement === document.body || document.activeElement === prevBtn.current)) nextBtn.current?.focus();
    if (idx === 6 && document.activeElement !== prevBtn.current && (document.activeElement === document.body || document.activeElement === nextBtn.current)) prevBtn.current?.focus();
  }, [idx, days]);

  // 페이지가 바뀌면 새 날짜를 읽어 준다 (처음 열 때는 제목을 읽으므로 빼고)
  const lastSaid = useRef(longLabel(days[idx]));
  useEffect(() => {
    const label = longLabel(days[idx]);
    if (label === lastSaid.current) return;
    lastSaid.current = label;
    setAnnounce(label);
  }, [idx, days]);

  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, [contenteditable="true"]')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); goDay(idx - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); goDay(idx + 1); }
  };

  const tab = (t: PaperTab) => {
    if (t === 'news') nav({ name: 'news' });
    if (t === 'write') nav({ name: 'compose' });
  };

  return (
    <div className="diary">
      <header className="diary-head">
        <h1 className="diary-head__title">주간 다이어리</h1>
        <div className="diary-head__week">
          <button type="button" className="diary-head__week-btn" onClick={() => goWeek(-1, 'last')}>지난주</button>
          <span className="diary-head__range">{shortDate(days[0])} – {shortDate(days[6])}</span>
          <button type="button" className="diary-head__week-btn" onClick={() => goWeek(1, 'first')}>다음 주</button>
        </div>
      </header>

      <div className="diary-tabs" role="group" aria-label="요일">
        {days.map((iso, i) => {
          const d = weekdayOf(iso);
          return (
            <button
              key={iso}
              type="button"
              className="diary-tab"
              aria-label={`${longLabel(iso)}${iso === today ? ', 오늘' : ''}`}
              aria-current={i === idx ? 'true' : undefined}
              onClick={() => goDay(i)}
            >
              <span className="diary-tab__pill" aria-hidden="true">{d}</span>
              <span className={`diary-tab__date${iso === today ? ' diary-tab__date--today' : ''}`} aria-hidden="true">{Number(iso.slice(8))}</span>
            </button>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">{announce}</p>

      {loading ? (
        <p className="diary__note" aria-busy="true">다이어리를 불러오고 있어요</p>
      ) : failed ? (
        <div className="diary__note" role="alert">
          <p>다이어리를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.</p>
          <button type="button" className="news__btn" onClick={onRefresh}>다시 불러오기</button>
        </div>
      ) : (
        <div
          className="diary-pager"
          onKeyDown={onKey}
          onFocus={() => { pagerFocused.current = true; }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) pagerFocused.current = e.relatedTarget === null; }}
        >
          <button ref={prevBtn} type="button" className="diary-pager__btn" aria-label="이전 날" disabled={idx === 0} onClick={() => goDay(idx - 1)}>
            <Chevron dir="left" />
          </button>
          <div ref={scroller} className="diary-pager__scroller" tabIndex={-1}>
            <div ref={(el) => { pages.current[0] = el; }} className="diary-page diary-page--edge" aria-hidden="true">
              <p className="diary-page__edge">지난주로 넘어가요</p>
            </div>
            {days.map((iso, i) => (
              <div key={iso} ref={(el) => { pages.current[i + 1] = el; }} className="diary-page">
                <DayCell
                  day={weekdayOf(iso)}
                  dateText={shortDate(iso)}
                  dateLabel={longLabel(iso)}
                  entries={entriesOf(iso)}
                  highlight={isWeekend(weekdayOf(iso))}
                  onOpen={openEntry}
                  openLabel="영수증 보기"
                />
              </div>
            ))}
            <div ref={(el) => { pages.current[8] = el; }} className="diary-page diary-page--edge" aria-hidden="true">
              <p className="diary-page__edge">다음 주로 넘어가요</p>
            </div>
          </div>
          <button ref={nextBtn} type="button" className="diary-pager__btn" aria-label="다음 날" disabled={idx === 6} onClick={() => goDay(idx + 1)}>
            <Chevron dir="right" />
          </button>
        </div>
      )}

      <BottomNav current="diary" onNavigate={tab} />
    </div>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}
