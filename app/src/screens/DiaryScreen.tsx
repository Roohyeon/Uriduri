import { useMemo, useRef, useState, type ReactNode } from 'react';
import type { Receipt } from '../data';
import { addDays, todayIso, type IsoDate } from '../lib/dates';
import { issueNo, weekDays, weekOfMonth } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { BottomNav, weekdayOf, WEEKDAY_KO, type PaperTab } from '../components/paper';
import type { BoardData, Nav, Session } from '../App';
import './DiaryScreen.css';

/*
 * 주간 다이어리 — 이번 주 편성표 (2026-11-23 대표 결정: 시안 J), 주소 /diary
 * - 홈 신문의 속면처럼: "제 N호 · M월 W주차" 머리 → 이중선 → 'This Week' 면 제목 → 실선
 * - 한 주 7일을 신문 편성표처럼 한 줄씩: 요일·날짜 | 첫 기록 한 줄(쓴 사람 색) · 쓴 사람·사진 수 | 첫 사진
 * - 줄을 누르면 그날 일기면(/diary/날짜, DiaryDayScreen)으로. 꾸미기(스티커)는 일기면에서
 * - 지난주 / 다음 주 단추. → 밀면 홈(신문)으로
 * - 한 주의 시작(일요일/월요일)은 설정에서 고른다 (lib/weekStartPref.ts)
 */

/** 일기면에서 돌아오면 보던 주를 다시 보여 준다 */
let lastWeek: IsoDate | null = null;
export const rememberDiaryWeek = (iso: IsoDate) => { lastWeek = iso; };

/** 하단 메뉴 연필: 예전 작성 화면(/new) 대신 오늘 일기면을 열고 빈 기사 틀을 펼친다 (2026-11-24 대표 요청) */
let draftAt = 0; // 연필을 누른 시각 — 화면 넘김(약 0.3초) 뒤 일기면이 열릴 때만 쓴다 (개발 모드에서 두 번 그려도 같게, 지우지 않고 시간으로 본다)
export const draftRequested = () => Date.now() - draftAt < 2000;
export const writeToday = (nav: Nav) => {
  draftAt = Date.now();
  slideTo('next', () => nav({ name: 'diaryDay', date: todayIso() }));
};

/** 날짜별 기록 (쓴 순서대로) */
export function useEntriesByDate(board: BoardData) {
  return useMemo(() => {
    const created = new Map(board.records.map((r) => [r.id, r.createdAt]));
    const map = new Map<IsoDate, (Receipt & { createdAt: number })[]>();
    for (const r of board.receipts) map.set(r.date, [...(map.get(r.date) ?? []), { ...r, createdAt: created.get(r.id) ?? 0 }]);
    for (const list of map.values()) list.sort((a, b) => a.createdAt - b.createdAt);
    return map;
  }, [board.receipts, board.records]);
}

/** 일기 글 (일기면 빈 곳을 눌러 쓰는 글) — 날짜별로 이 기기에만 저장 (2026-11-24) */
export const noteKey = (roomId: string, iso: IsoDate) => `uriduri.diary.note.v1.${roomId}.${iso}`;
export const loadNote = (key: string) => {
  try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
};
export const saveNote = (key: string, text: string) => {
  try {
    if (text.trim()) localStorage.setItem(key, text);
    else localStorage.removeItem(key);
  } catch { /* 저장이 막힌 브라우저: 이번만 유지 */ }
};

/** 11월 23일 월요일 */
export const longLabel = (iso: IsoDate) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 ${WEEKDAY_KO[weekdayOf(iso)]}`;
};
const shortDate = (iso: IsoDate) => {
  const [, m, d] = iso.split('-');
  return `${m}.${d}`;
};

/** 신문 속면 머리: 위 줄(meta) → 이중선 → 면 제목(영문) + 한국어 부제 → 실선 */
export function DiaryMasthead({ title, sub, meta }: { title: string; sub: string; meta: ReactNode }) {
  return (
    <header className="dmast">
      <div className="dmast__meta">{meta}</div>
      <div className="dmast__flag">
        <h1 className="dmast__title">{title}</h1>
        <span className="dmast__sub">{sub}</span>
      </div>
    </header>
  );
}

export function DiaryScreen({ session, board, nav, onRefresh }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  onOpen?: (r: Receipt) => void;
  onRefresh: () => void;
}) {
  const me = session.user!.id;
  const room = session.room!;
  const today = todayIso();
  const [start] = useState(getWeekStart);
  const [anchor, setAnchor] = useState<IsoDate>(() => lastWeek ?? today);
  const days = useMemo(() => weekDays(anchor, start), [anchor, start]);
  const byDate = useEntriesByDate(board);
  const { month, week } = weekOfMonth(days[0], start);

  const loading = board.status === 'loading' && !board.records.length;
  const failed = board.status === 'error' && !board.records.length;

  const goWeek = (dir: -1 | 1) => {
    const next = addDays(days[0], dir * 7);
    lastWeek = next;
    setAnchor(next);
  };
  const openDay = (iso: IsoDate) => {
    lastWeek = iso;
    slideTo('next', () => nav({ name: 'diaryDay', date: iso }));
  };
  const goHome = () => slideTo('prev', () => nav({ name: 'news' }));

  // → 밀면 홈(신문)으로
  const rootRef = useRef<HTMLDivElement>(null);
  useSwipe(rootRef, { onRight: goHome });

  const tab = (t: PaperTab) => {
    if (t === 'news') goHome();
    if (t === 'write') writeToday(nav);
  };

  return (
    <div ref={rootRef} className="diary dweek">
      <DiaryMasthead
        title="This Week"
        sub="이번 주 편성표"
        meta={<span>제 {issueNo(room.anniversary, days[0], start)}호 · {month}월 {week}주차</span>}
      />

      <div className="dweek__nav">
        <button type="button" className="dweek__navbtn" onClick={() => goWeek(-1)}>‹ 지난주</button>
        <span className="dweek__range">{shortDate(days[0])} – {shortDate(days[6])}</span>
        <button type="button" className="dweek__navbtn" onClick={() => goWeek(1)}>다음 주 ›</button>
      </div>

      {loading ? (
        <p className="diary__note" aria-busy="true">다이어리를 불러오고 있어요</p>
      ) : failed ? (
        <div className="diary__note" role="alert">
          <p>다이어리를 불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.</p>
          <button type="button" className="news__btn" onClick={onRefresh}>다시 불러오기</button>
        </div>
      ) : (
        <ul className="dweek__list" aria-label={`${month}월 ${week}주차 요일별 기록`}>
          {days.map((iso) => {
            const list = byDate.get(iso) ?? [];
            const first = list[0];
            const note = first ? '' : loadNote(noteKey(room.id, iso)).trim().split('\n')[0];
            const day = weekdayOf(iso);
            const isToday = iso === today;
            const who = [...new Set(list.map((r) => (r.authorId === me ? '나' : r.author)))];
            const photos = list.filter((r) => r.photo.src);
            const meta = [who.join(' · '), photos.length ? `사진 ${photos.length}` : '', list.length > 1 ? `기록 ${list.length}` : '', isToday ? '오늘' : ''].filter(Boolean).join(' · ');
            return (
              <li key={iso} className={isToday ? 'is-today' : undefined}>
                <button
                  type="button"
                  className="dweek__row"
                  aria-label={`${longLabel(iso)}${isToday ? ', 오늘' : ''}, ${first ? `${list.length}개 기록` : note ? `일기 ${note}` : '기록 없음'}, 일기면 열기`}
                  onClick={() => openDay(iso)}
                >
                  <span className={`dweek__day${isToday ? ' is-today' : ''}${day === 'SUN' || day === 'SAT' ? ' is-weekend' : ''}`} aria-hidden="true">
                    <span className="dweek__dayname">{day}</span>
                    <span className="dweek__daynum">{Number(iso.slice(8))}</span>
                  </span>
                  <span className="dweek__body" aria-hidden="true">
                    {first ? (
                      <span className={`dweek__title${first.authorId === me ? '' : ' is-partner'}`}>{first.memo || first.place || '기록'}</span>
                    ) : note ? (
                      <span className="dweek__title">{note}</span>
                    ) : (
                      <span className="dweek__empty">아직 아무도 쓰지 않았어요</span>
                    )}
                    {meta && <span className="dweek__meta">{meta}</span>}
                  </span>
                  {photos[0] ? (
                    <span className="dweek__thumb" aria-hidden="true" style={{ backgroundImage: `url("${photos[0].photo.src}")` }} />
                  ) : (
                    <span className="dweek__thumb dweek__thumb--empty" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <BottomNav current="diary" onNavigate={tab} />
    </div>
  );
}
