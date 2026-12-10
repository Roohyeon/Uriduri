import { useMemo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { Receipt } from '../data';
import { todayIso, type IsoDate } from '../lib/dates';
import { inWeek } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { partnerPickNotice, pickFrontPage, pickNoticeSeen } from '../lib/cover';
import { getHomeBlocks, getSwipeTarget, HOME_BLOCKS, setHomeBlocks, type HomeBlock } from '../lib/prefs';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { BottomNav, NewsHeader, NotebookIcon, weekdayOf, type PaperTab } from '../components/paper';
import { HomePills } from '../components/home/HomePills';
import { ScheduleBlock } from '../components/home/ScheduleBlock';
import { Sheet } from '../components/ui';
import { iGa } from '../components/diary/DayArticle';
import { openToday, useEntriesByDate, writeToday } from './diaryShared';
import type { BoardData, Nav, Session } from '../App';
import './NewsScreen.css';

/*
 * 홈 — 이번 주 1면 (기획서 6-4, design.md 5장, 2026-12-03), 주소 /
 * ① 제호 → ② 1면 기사(두 사람이 지정한 것, 없으면 가장 최근) → ③ 홈에 더한 블록(편성표·할 일·버킷리스트) + [+] 홈에 더하기
 * - 1면 기사: 날짜줄(작성자) → 지면 폭 대표 사진 → 제목 → (둘이 고른 1면). 바이라인·찜·반응은 넣지 않는다. 누르면 그날 일기면
 * - 왼쪽으로 밀면 설정에서 고른 화면(기본 캘린더)
 */

const EN_DAY = { SUN: 'SUNDAY', MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY' } as const;
const EN_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** WEDNESDAY · DEC 2 */
export const enDateline = (iso: IsoDate) => `${EN_DAY[weekdayOf(iso)]} · ${EN_MON[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8))}`;

/** 홈에서 왼쪽으로 밀 때 / 설정 "밀어서 열 화면" */
export function openSwipeTarget(nav: Nav) {
  const t = getSwipeTarget();
  if (t === 'today') { slideTo('next', () => nav({ name: 'diaryDay', date: todayIso() })); return; }
  slideTo('next', () => nav({ name: t }));
}

export function NewsScreen({ session, board, nav, onRefresh }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  onOpen?: (r: Receipt) => void;
  onRefresh: () => void;
}) {
  const room = session.room!;
  const today = todayIso();
  const byDate = useEntriesByDate(board);

  const front = useMemo(
    () => pickFrontPage(inWeek(board.receipts, today, getWeekStart()), room.members.map((m) => m.id)),
    [board.receipts, today, room.members],
  );

  // 상대가 대표로 고른 기사 글 알림 띠 (2026-12-09 사용자 요청): 보러 가거나 닫으면 다시 안 나온다
  const me = session.user?.id ?? '';
  const partner = room.members.find((m) => m.id !== me);
  const [seenAt, setSeenAt] = useState(() => pickNoticeSeen.get(room.id, me));
  const notice = useMemo(
    () => partnerPickNotice(inWeek(board.receipts, today, getWeekStart()), me, partner?.id, seenAt),
    [board.receipts, today, me, partner?.id, seenAt],
  );
  const seeNotice = (at: number) => { pickNoticeSeen.set(room.id, me, at); setSeenAt(at); };

  const [blocks, setBlocksState] = useState<HomeBlock[]>(getHomeBlocks);
  const saveBlocks = (v: HomeBlock[]) => { setHomeBlocks(v); setBlocksState(v); };
  const [adding, setAdding] = useState(false);
  const [blockMenu, setBlockMenu] = useState<HomeBlock | null>(null);

  const openDay = (iso: IsoDate) => slideTo('next', () => nav({ name: 'diaryDay', date: iso }));
  const tab = (t: PaperTab) => {
    if (t === 'calendar') slideTo('prev', () => nav({ name: 'calendar' }));
    if (t === 'today') openToday(nav);
  };

  const root = useRef<HTMLDivElement>(null);
  // 끝에서 밀면 하단 메뉴 순서대로: 오른쪽 끝 ← 오늘의 기록, 왼쪽 끝 → 캘린더. 가운데서 왼쪽으로 밀면 설정에서 고른 화면 (2026-12-03)
  useSwipe(root, { onLeft: () => openSwipeTarget(nav), onEdgeLeft: () => tab('today'), onEdgeRight: () => tab('calendar') });

  // 블록 어디든 꾹 누르면 빼기·순서 바꾸기 (블록 안 버튼 위에서도. 2026-12-03 사용자 요청)
  // 꾹 누르기가 걸리면 손을 뗄 때 생기는 클릭(그날 일기면 열기)은 막는다. 손가락이 움직이면(스크롤) 취소
  const holdTimer = useRef<number>();
  const hold = useRef<{ x: number; y: number; fired: boolean } | null>(null);
  const holdDown = (b: HomeBlock) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    hold.current = { x: e.clientX, y: e.clientY, fired: false };
    holdTimer.current = window.setTimeout(() => { if (hold.current) hold.current.fired = true; setBlockMenu(b); }, 500);
  };
  const holdCancel = () => window.clearTimeout(holdTimer.current);
  const holdMove = (e: PointerEvent) => {
    const h = hold.current;
    if (h && !h.fired && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) holdCancel();
  };
  const swallowClick = (e: MouseEvent) => {
    if (hold.current?.fired) { e.preventDefault(); e.stopPropagation(); }
    hold.current = null;
  };

  const loading = board.status === 'loading' && !board.records.length;
  const failed = board.status === 'error' && !board.records.length;
  const f = front?.item;

  return (
    <div ref={root} className="news">
      <NewsHeader onSettings={() => nav({ name: 'settings' })} />

      {notice && (
        <div className="pick-notice" role="status">
          <button type="button" className="pick-notice__link" onClick={() => { seeNotice(notice.at); openDay(notice.item.date); }}>
            {iGa(partner?.nickname ?? '상대')} 대표로 골랐어요: ‘{notice.item.memo}’ <span className="pick-notice__go">보러 가기</span>
          </button>
          <button type="button" className="pick-notice__close" aria-label="알림 닫기" onClick={() => seeNotice(notice.at)}>
            <span aria-hidden="true">✕</span>
          </button>
        </div>
      )}

      {/* ② 1면 기사 */}
      {loading ? (
        <section className="front front--skel" aria-busy="true">
          <p className="sr-only" role="status">신문을 불러오고 있어요</p>
          <p className="front__dateline" aria-hidden="true">&nbsp;</p>
          <div className="front__photo front__photo--empty" aria-hidden="true" />
        </section>
      ) : failed ? (
        <section className="front" role="alert">
          <p className="front__title">신문을 불러오지 못했어요</p>
          <button type="button" className="news-primary front__cta" onClick={onRefresh}>다시 불러오기</button>
        </section>
      ) : !f ? (
        <section className="front" aria-label="1면">
          <p className="front__dateline"><span>{enDateline(today)}</span></p>
          {/* 빈 사진 칸 자체가 '오늘 글 쓰기' 버튼 (2026-12-03 사용자 요청) */}
          <button type="button" className="front__photo front__photo--empty front__write" onClick={() => writeToday(nav)}>
            <span className="news-primary front__cta">오늘 글 쓰기</span>
          </button>
        </section>
      ) : (
        <section className="front" aria-label="이번 주 1면">
          <button type="button" className="front__link" onClick={() => openDay(f.date)}>
            <span className="front__dateline">
              <span>
                {front?.chosen && <span className="front__chosen">둘이 고른 1면<span aria-hidden="true"> · </span></span>}
                {enDateline(f.date)}
              </span>
              <span><span className="sr-only">글 </span>{f.author}</span>
            </span>
            <span className="front__photo">
              {f.photo.src ? <img src={f.photo.src} alt={f.photo.label} /> : <span className="front__photo--empty" />}
            </span>
            {/* 사진 설명 줄은 없앴고, 제목 아래 내용을 함께 보여 준다 (2026-12-10 사용자 요청) */}
            <span className="front__title">{f.memo}</span>
            {f.body && <span className="front__body">{f.body}</span>}
            <span className="sr-only">, 일기면 열기</span>
          </button>
        </section>
      )}

      {/* ③ 홈에 더한 블록 (편성표 · 우리의 할 일 · 버킷리스트). 처음엔 비어 있다 */}
      {blocks.map((b) =>
        b === 'schedule' ? (
          <div key={b} className="home-block" onPointerDown={holdDown(b)} onPointerMove={holdMove} onPointerUp={holdCancel} onPointerLeave={holdCancel} onPointerCancel={holdCancel} onClickCapture={swallowClick} onContextMenu={(e) => { e.preventDefault(); holdCancel(); setBlockMenu(b); }}>
            <ScheduleBlock byDate={byDate} onOpenDay={openDay} />
          </div>
        ) : b === 'notebook' ? (
          <div key={b} className="home-block" onPointerDown={holdDown(b)} onPointerMove={holdMove} onPointerUp={holdCancel} onPointerLeave={holdCancel} onPointerCancel={holdCancel} onClickCapture={swallowClick} onContextMenu={(e) => { e.preventDefault(); holdCancel(); setBlockMenu(b); }}>
            <button type="button" className="home-link" onClick={() => slideTo('next', () => nav({ name: 'notebook' }))}>
              <NotebookIcon size={22} stroke={1.7} />
              <span className="home-link__name">스티커 다이어리</span>
              <span aria-hidden="true">›</span>
            </button>
          </div>
        ) : (
          // 알약은 꾹 누르면 항목 고치기라, 블록 꾹 누르기 메뉴는 걸지 않는다. 빼기는 [+] 창에서
          <HomePills key={b} kind={b} />
        ),
      )}
      <div className="home-add">
        <button type="button" className="art__line-pill" aria-label="홈에 더하기" onClick={() => setAdding(true)}>+</button>
      </div>

      {adding && (
        <Sheet title="홈에 더하기" onClose={() => setAdding(false)}>
          <ul className="block-list">
            {HOME_BLOCKS.map((b) => {
              const on = blocks.includes(b.id);
              return (
                <li key={b.id} className="block-list__row">
                  <span>
                    <span className="block-list__name">{b.name}</span>
                    {b.note && <span className="block-list__note">{b.note}</span>}
                  </span>
                  <button type="button" className="art__line-pill" aria-pressed={on} onClick={() => { saveBlocks(on ? blocks.filter((x) => x !== b.id) : [...blocks, b.id]); setAdding(false); }}>
                    {on ? '빼기' : '더하기'}
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}
      {blockMenu && (
        <Sheet title={`${HOME_BLOCKS.find((b) => b.id === blockMenu)?.name} 블록`} onClose={() => setBlockMenu(null)}>
          {blocks.length > 1 && (
            <>
              <button type="button" className="art__line-pill" disabled={blocks[0] === blockMenu} onClick={() => { const i = blocks.indexOf(blockMenu); const v = [...blocks]; [v[i - 1], v[i]] = [v[i], v[i - 1]]; saveBlocks(v); setBlockMenu(null); }}>위로</button>
              <button type="button" className="art__line-pill" disabled={blocks[blocks.length - 1] === blockMenu} onClick={() => { const i = blocks.indexOf(blockMenu); const v = [...blocks]; [v[i + 1], v[i]] = [v[i], v[i + 1]]; saveBlocks(v); setBlockMenu(null); }}>아래로</button>
            </>
          )}
          <button type="button" className="news-primary" onClick={() => { saveBlocks(blocks.filter((x) => x !== blockMenu)); setBlockMenu(null); }}>홈에서 빼기</button>
        </Sheet>
      )}

      <BottomNav current="home" onNavigate={tab} />
    </div>
  );
}
