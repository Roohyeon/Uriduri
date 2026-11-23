import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import type { Receipt } from '../data';
import { addDays, dday, isIsoDate, todayIso, type IsoDate } from '../lib/dates';
import { weekDays } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { useToast } from '../components/ui';
import { DecorBoard, type DecorApi } from '../components/diary/DecorBoard';
import { CameraIcon, StickerIcon, useDecorSheets, WidgetIcon } from '../components/diary/DecorTools';
import { BottomNav, CheckStrip, weekdayOf, type PaperTab } from '../components/paper';
import { DiaryMasthead, longLabel, rememberDiaryWeek, useEntriesByDate } from './DiaryScreen';
import type { BoardData, Nav, Session } from '../App';
import './DiaryScreen.css';

/*
 * 다이어리 일기면 — 하루 = 신문 기사 한 편 (2026-11-23 대표 결정: 시안 H), 주소 /diary/2026-11-23
 * - 편성표(/diary)에서 줄을 누르면 온다. 왼쪽 위 '‹ 이번 주'로 돌아간다
 * - 머리: 이중선 → 'Diary' 면 제목 → 요일 색인(신문 목차처럼 세로선, 지금 날은 굵은 밑줄)
 * - 기사: 날짜줄(MONDAY · NOV 23) → 첫 기록이 제목 → 바이라인(글 · 쓴 사람 | 시각) → 사진·사진 설명(장소)
 *         → 체크 띠 → 나머지 기록은 인용(“ ”), 쓴 사람 색
 * - 꾸미기: 기사 위 한 겹(DecorBoard, 날짜별 저장 — 예전 하루 장과 같은 저장 자리). 스티커·사진·위젯 단추는 머리 오른쪽
 * - ← 밀면 다음 날, → 밀면 전날 (꾸미는 중에는 쉰다). 아래 쪽번호 줄도 같은 일
 */

/** 오후 3:20 */
const clock = (ms: number) => {
  if (!ms) return '';
  const d = new Date(ms);
  const h = d.getHours();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const EN_DAY = { SUN: 'SUNDAY', MON: 'MONDAY', TUE: 'TUESDAY', WED: 'WEDNESDAY', THU: 'THURSDAY', FRI: 'FRIDAY', SAT: 'SATURDAY' } as const;
const EN_MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function DiaryDayScreen({ session, board, nav, onOpen, date }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  onOpen: (r: Receipt) => void;
  date: string;
}) {
  const me = session.user!.id;
  const room = session.room!;
  const today = todayIso();
  const iso: IsoDate = isIsoDate(date) ? date : today;
  const [start] = useState(getWeekStart);
  const days = useMemo(() => weekDays(iso, start), [iso, start]);
  const list = useEntriesByDate(board).get(iso) ?? [];
  const [lead, ...rest] = list;
  useEffect(() => rememberDiaryWeek(iso), [iso]); // 편성표로 돌아가면 이 주를 보여 준다

  // ── 꾸미기 ──
  const [toast, showToast] = useToast(5000, 'calc(var(--nav-clearance) + 16px)');
  const [editing, setEditing] = useState(false);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const decorApi = useRef<DecorApi | null>(null) as MutableRefObject<DecorApi | null>;
  const suggestions = useMemo(() => [...new Set(board.receipts.map((r) => r.memo.trim()).filter(Boolean))].slice(0, 5), [board.receipts]);
  const decor = useDecorSheets({ roomId: room.id, me, today: iso, dplus: dday(room.anniversary, iso), suggestions, api: decorApi, showToast });

  // ── 넘기기: 다음 날 ← / → 전날, 편성표로 ──
  const goDay = (n: -1 | 1) => {
    if (editingRef.current) return;
    slideTo(n > 0 ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: addDays(iso, n) }, { replace: true }));
  };
  const pickDay = (d: IsoDate) => {
    if (d === iso) return;
    slideTo(d > iso ? 'next' : 'prev', () => nav({ name: 'diaryDay', date: d }, { replace: true }));
  };
  const back = () => slideTo('prev', () => nav({ name: 'diary' }));
  const rootRef = useRef<HTMLDivElement>(null);
  useSwipe(rootRef, { onLeft: () => goDay(1), onRight: () => goDay(-1) });

  const tab = (t: PaperTab) => {
    if (t === 'news') slideTo('prev', () => nav({ name: 'news' }));
    if (t === 'diary') back();
    if (t === 'write') nav({ name: 'compose' });
  };

  const wd = weekdayOf(iso);
  const [, mm, dd] = iso.split('-').map(Number);
  const who = (r: Receipt) => (r.authorId === me ? '나' : r.author);
  const loading = board.status === 'loading' && !board.records.length;

  return (
    <div ref={rootRef} className={`diary dday${editing ? ' is-decor-editing' : ''}`}>
      <DiaryMasthead
        title="Diary"
        sub="우리 일기면"
        meta={
          <>
            <button type="button" className="dmast__back" onClick={back}>‹ 이번 주</button>
            <span className="dmast__tools" role="group" aria-label={`${longLabel(iso)} 꾸미기`}>
              <button type="button" className="dmast__tool" aria-label="스티커 붙이기" title="스티커" onClick={() => decor.setOpen({ kind: 'stickers' })}><StickerIcon /></button>
              <button type="button" className="dmast__tool" aria-label="사진 찍어 붙이기" title="사진" onClick={() => decor.setOpen({ kind: 'camera' })}><CameraIcon size={22} /></button>
              <button type="button" className="dmast__tool" aria-label="위젯 붙이기" title="위젯" onClick={() => decor.setOpen({ kind: 'widgets' })}><WidgetIcon /></button>
            </span>
          </>
        }
      />

      <nav className="dday__index" aria-label="요일">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            className="dday__indexbtn"
            aria-label={`${longLabel(d)}${d === today ? ', 오늘' : ''}`}
            aria-current={d === iso ? 'page' : undefined}
            onClick={() => pickDay(d)}
          >
            <span className="dday__indexname">{weekdayOf(d)}</span>
            <span className="dday__indexnum">{Number(d.slice(8))}</span>
          </button>
        ))}
      </nav>

      <div className="dday__scroll">
        <DecorBoard
          key={iso}
          roomId={room.id}
          scope={`day.${iso}`}
          className="day-decor"
          me={me}
          covered={false}
          ready={!loading}
          widgets={NO_WIDGETS}
          api={decorApi}
          onEditingChange={setEditing}
          onEditPiece={decor.editPiece}
          onOpenPhoto={() => nav({ name: 'album' })}
          onFillFrame={decor.fillFrame}
          onChangeStyle={decor.changeStyle}
        >
          <article className="dday__article" aria-label={longLabel(iso)}>
            <p className="dday__dateline">
              {EN_DAY[wd]} · {EN_MON[mm - 1]} {dd}{iso === today ? ' · 오늘' : ''}
            </p>
            {loading ? (
              <p className="dday__empty" aria-busy="true">일기면을 불러오고 있어요</p>
            ) : !lead ? (
              <p className="dday__empty">아직 아무도 쓰지 않은 날이에요</p>
            ) : (
              <>
                <h2 className={`dday__headline${lead.authorId === me ? '' : ' is-partner'}`}>
                  <button type="button" className="dday__link" onClick={() => onOpen(lead)}>{lead.memo || lead.place || '기록'}</button>
                </h2>
                <p className="dday__byline">글 · {who(lead)}{lead.createdAt ? <> &nbsp;|&nbsp; {clock(lead.createdAt)}</> : null}</p>
                {lead.photo.src && (
                  <figure className="dday__figure">
                    <button type="button" className="dday__photo" aria-label={`${lead.photo.label || '사진'}, 영수증 보기`} onClick={() => onOpen(lead)}>
                      <img src={lead.photo.src} alt="" />
                    </button>
                    {lead.place && <figcaption className="dday__caption">{lead.place}</figcaption>}
                  </figure>
                )}
                {rest.length > 0 && (
                  <>
                    <div className="dday__strip" aria-hidden="true"><CheckStrip height={12} /></div>
                    {rest.map((r) => (
                      <blockquote key={r.id} className={`dday__quote${r.authorId === me ? '' : ' is-partner'}`}>
                        <span className="dday__qmark" aria-hidden="true">“</span>
                        <div>
                          <button type="button" className="dday__link dday__qtext" onClick={() => onOpen(r)}>{r.memo || r.place || '기록'}</button>
                          <p className="dday__qby">— {who(r)}{r.createdAt ? ` · ${clock(r.createdAt)}` : ''}</p>
                        </div>
                      </blockquote>
                    ))}
                  </>
                )}
              </>
            )}
          </article>
        </DecorBoard>
      </div>

      <div className="dday__foot">
        <button type="button" className="dday__footbtn" onClick={() => goDay(-1)} aria-label={`전날, ${longLabel(addDays(iso, -1))}`}>‹ {Number(addDays(iso, -1).slice(8))}일 {weekdayOf(addDays(iso, -1))}</button>
        <span className="dday__footmid" aria-hidden="true">{mm}.{String(dd).padStart(2, '0')}</span>
        <button type="button" className="dday__footbtn" onClick={() => goDay(1)} aria-label={`다음 날, ${longLabel(addDays(iso, 1))}`}>{Number(addDays(iso, 1).slice(8))}일 {weekdayOf(addDays(iso, 1))} ›</button>
      </div>

      {!editing && <BottomNav current="diary" onNavigate={tab} />}
      {decor.sheets}
      {toast}
    </div>
  );
}

const NO_WIDGETS: never[] = [];
