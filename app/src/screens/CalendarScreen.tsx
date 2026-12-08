import { useMemo, useRef, useState } from 'react';
import { addDays, todayIso, type IsoDate } from '../lib/dates';
import { getWeekStart } from '../lib/weekStartPref';
import { draftDates } from '../lib/drafts';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { BottomNav, NotebookIcon, WEEKDAYS, WEEKDAY_KO, weekdayOf, type PaperTab } from '../components/paper';
import { DiaryMasthead, openToday, useEntriesByDate, writeToday } from './diaryShared';
import type { BoardData, Nav, Session } from '../App';
import './DiaryScreen.css';

/*
 * 캘린더 — 한 달 (기획서 6-5, 2026-12-03), 주소 /calendar
 * - 7칸 달력, 요일 시작은 설정의 한 주 시작 요일. 요일은 영어 대문자(화면 읽기는 한국어)
 * - 기사 글이 있는 날: 그날 가장 먼저 발행한 사진 썸네일, 여러 편이면 오른쪽 위 개수. 저장만 한 날은 작은 점
 * - 오늘은 테두리, 오늘 이후는 흐리게. 날짜를 누르면 그날 일기면
 * - ‹ › 단추로 달 넘기기. 좌우로 밀면 달이 아니라 하단 메뉴 탭으로: ← 밀면 홈 (2026-12-07). [오늘]로 이번 달. 사귄 날보다 앞선 달로는 가지 않는다
 * - 공책 아이콘(오늘 옆) → 스티커 다이어리
 */

const monthKey = (iso: IsoDate) => iso.slice(0, 7);
const shiftMonth = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

export function CalendarScreen({ session, board, nav }: { session: Session; board: BoardData; nav: Nav }) {
  const room = session.room!;
  const me = session.user!.id;
  const today = todayIso();
  const start = getWeekStart();
  const byDate = useEntriesByDate(board);
  const drafts = useMemo(() => draftDates(room.id, me), [room.id, me]);
  const minMonth = monthKey(room.anniversary);
  const [ym, setYm] = useState(() => monthKey(today));
  const [y, m] = ym.split('-').map(Number);

  const go = (n: number) => setYm((cur) => {
    const next = shiftMonth(cur, n);
    return next < minMonth ? cur : next;
  });

  const cells = useMemo(() => {
    const first = `${ym}-01`;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const sun0 = WEEKDAYS.indexOf(weekdayOf(first));
    const lead = start === 'sun' ? sun0 : (sun0 + 6) % 7;
    return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  }, [ym, y, m, start]);
  const heads = start === 'sun' ? WEEKDAYS : [...WEEKDAYS.slice(1), WEEKDAYS[0]];
  const count = cells.reduce((n, iso) => n + (iso ? byDate.get(iso)?.length ?? 0 : 0), 0);

  const openDay = (iso: IsoDate) => slideTo('next', () => nav({ name: 'diaryDay', date: iso }));
  const tab = (t: PaperTab) => {
    if (t === 'home') slideTo('next', () => nav({ name: 'news' }));
    if (t === 'today') openToday(nav);
  };
  const root = useRef<HTMLDivElement>(null);
  // 밀면 달이 아니라 화면 전체가 하단 메뉴 다음 칸(홈)으로 (2026-12-07). 캘린더가 첫 칸이라 → 밀기는 없다
  useSwipe(root, { onLeft: () => tab('home') });

  return (
    <div ref={root} className="diary dcal">
      <DiaryMasthead title="Calendar" sub="우리 캘린더" meta={<span>발행 {room.members.map((x) => x.nickname).join('·')}</span>} />

      <div className="dcal__bar">
        <button type="button" className="dcal__nav" aria-label="지난달" disabled={shiftMonth(ym, -1) < minMonth} onClick={() => go(-1)}>‹</button>
        <h2 className="dcal__month" aria-live="polite">
          {y}년 {m}월 <span className="dcal__count">{count}편</span>
        </h2>
        <button type="button" className="dcal__nav" aria-label="다음 달" onClick={() => go(1)}>›</button>
        <span className="dcal__tools">
          <button type="button" className="dcal__today" disabled={ym === monthKey(today)} onClick={() => setYm(monthKey(today))}>오늘</button>
          <button type="button" className="dcal__icon" aria-label="스티커 다이어리" onClick={() => slideTo('next', () => nav({ name: 'notebook' }))}>
            <NotebookIcon size={22} stroke={1.7} />
          </button>
        </span>
      </div>

      <div className="dcal__grid" role="grid" aria-label={`${y}년 ${m}월`}>
        <div className="dcal__heads" role="row">
          {heads.map((w) => <span key={w} role="columnheader" className="dcal__head" aria-label={WEEKDAY_KO[w]}>{w}</span>)}
        </div>
        <div className="dcal__days" role="row">
          {cells.map((iso, i) => {
            if (!iso) return <span key={`l${i}`} className="dcal__cell is-blank" aria-hidden="true" />;
            const list = byDate.get(iso) ?? [];
            const first = list[0];
            const draft = !first && drafts.has(iso);
            const isToday = iso === today;
            const label = [`${m}월 ${Number(iso.slice(8))}일 ${WEEKDAY_KO[weekdayOf(iso)]}`, isToday && '오늘', list.length ? `기사 글 ${list.length}편` : draft ? '저장만 한 글 있음' : ''].filter(Boolean).join(', ');
            return (
              <button
                key={iso}
                type="button"
                role="gridcell"
                className={`dcal__cell${isToday ? ' is-today' : ''}${iso > today ? ' is-future' : ''}${first ? ' has-photo' : ''}`}
                aria-label={label}
                aria-current={isToday ? 'date' : undefined}
                onClick={() => openDay(iso)}
              >
                {first?.photo.src && <img className="dcal__thumb" src={first.photo.src} alt="" />}
                {first && !first.photo.src && <span className="dcal__thumb dcal__thumb--empty" aria-hidden="true" />}
                <span className="dcal__num" aria-hidden="true">{Number(iso.slice(8))}</span>
                {list.length > 1 && <span className="dcal__badge" aria-hidden="true">{list.length}</span>}
                {draft && <span className="dcal__dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {count === 0 && (
        <div className="dcal__empty">
          <button type="button" className="news-primary" onClick={() => writeToday(nav)}>이번 달 첫 기사 글 쓰기</button>
        </div>
      )}

      <BottomNav current="calendar" onNavigate={tab} />
    </div>
  );
}
