import { useId, useMemo, type CSSProperties } from 'react';
import { MOOD_NAMES, type Receipt } from '../data';
import { dday, todayIso } from '../lib/dates';
import { inWeek, issueNo, pickBriefs, pickFront, weekOfMonth } from '../lib/news';
import { Badge, BottomNav, DayLabel, NewsHeader, Polaroid, useLineClamp, weekdayOf, WEEKDAY_KO, type PaperTab } from '../components/paper';
import type { BoardData, Nav, Session } from '../App';
import './NewsScreen.css';

/*
 * 홈 — 주간 신문 (2026-11-23), 주소 /
 * 신문 헤더 → 이번 주 1면(손글씨 헤드라인 + 폴라로이드 + 기사) → 점선 → 이번 주 단신 → 배지 → 하단 메뉴
 * - 영수증 하나 = 그날 칸의 글 하나. 한 주 = 월~일 (lib/news.ts)
 * - 1면: 이번 주 영수증이 가장 많은 날, 같으면 최근 날짜. 그날 가장 늦게 쓴 글이 헤드라인
 * - 내 글 ink, 상대 글 partner 색 손글씨
 * - 연결: 설정 아이콘 → 설정 / 1면 사진 → 사진첩 / 글 → 영수증 상세
 *   하단 메뉴 다이어리 → 영수증 보드(/board), 쓰기 → 영수증 발행(/new) — 다이어리·쓰기 화면이 생기면 바꾼다
 * - 사진이 안 보이는 1면(사진 주소를 못 불러옴)은 글 중심으로
 * 예전 홈(자유 꾸미기 보드)은 /decor
 */

const mdText = (iso: string) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일`;
};

export function NewsScreen({ session, board, nav, onOpen, onRefresh }: {
  session: Session;
  board: BoardData;
  nav: Nav;
  /** 글 누르기 → 영수증 상세 (NEW 지우기 포함, App.openReceipt) */
  onOpen: (r: Receipt) => void;
  onRefresh: () => void;
}) {
  const room = session.room!;
  const me = session.user!.id;
  const today = todayIso();
  const { month, week } = weekOfMonth(today);
  const [y, m, d] = today.split('-');

  // 이번 주 글 → 1면 · 단신. 고르는 기준(쓴 시각)은 저장된 영수증에만 있어서 records로 고르고 화면용 receipts로 바꾼다
  const { front, sameDay, briefs, count } = useMemo(() => {
    const view = new Map(board.receipts.map((r) => [r.id, r]));
    const week = inWeek(board.records, today);
    const picked = pickFront(week);
    const toView = (ids: { id: string }[]) => ids.map((x) => view.get(x.id)).filter((r): r is Receipt => !!r);
    return {
      front: picked ? view.get(picked.item.id) : undefined,
      // 1면 날의 다른 글 (기사 본문에)
      sameDay: picked ? toView(pickBriefs(week.filter((r) => r.date === picked.date), picked.item.id, 99)) : [],
      briefs: picked ? toView(pickBriefs(week.filter((r) => r.date !== picked.date), undefined, 3)) : [],
      count: week.length,
    };
  }, [board.records, board.receipts, today]);

  const tab = (t: PaperTab) => {
    if (t === 'diary') nav({ name: 'list' });
    if (t === 'write') nav({ name: 'compose' });
  };
  const authorOf = (r: Receipt) => (r.authorId === me ? 'me' : 'partner');

  return (
    <div className="news">
      <NewsHeader issueNo={issueNo(room.anniversary, today)} dateText={`${y}. ${m}. ${d}`} month={month} week={week} onSettings={() => nav({ name: 'settings' })} />

      {board.status === 'loading' && !board.records.length ? (
        <p className="news__note" aria-busy="true">신문을 불러오고 있어요</p>
      ) : board.status === 'error' && !board.records.length ? (
        <div className="news__empty" role="alert">
          <p className="news__empty-title">신문을 불러오지 못했어요</p>
          <p className="news__note">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
          <button type="button" className="news__btn" onClick={onRefresh}>다시 불러오기</button>
        </div>
      ) : (
        <>
          <section className="news__front" aria-labelledby="news-front-title">
            <h2 id="news-front-title" className="news__section-title">이번 주 우리의 1면</h2>
            {front ? (
              <Front
                r={front}
                author={authorOf(front)}
                sameDay={sameDay}
                authorOf={authorOf}
                onOpen={onOpen}
                onAlbum={() => nav({ name: 'album' })}
              />
            ) : (
              <div className="news__empty">
                <p className="news__empty-title">이번 주 신문은 아직 비어 있어요</p>
                <p className="news__note">오늘 있었던 일을 남기면 1면에 실려요.</p>
                <button type="button" className="news__btn" onClick={() => nav({ name: 'compose' })}>오늘 글 쓰기</button>
              </div>
            )}
          </section>

          {front && (
            <section className="news__briefs" aria-labelledby="news-briefs-title">
              <h2 id="news-briefs-title" className="news__section-title news__section-title--small">이번 주 단신</h2>
              {briefs.length ? (
                <ul className="news__brief-list">
                  {briefs.map((r) => (
                    <li key={r.id}>
                      <button type="button" className={`news-brief news-brief--${authorOf(r)}`} onClick={() => onOpen(r)}>
                        <span className="news-brief__head">
                          <DayLabel day={weekdayOf(r.date)} />
                          <span className="news-brief__date">{mdText(r.date)}</span>
                        </span>
                        <span className="news-brief__text">
                          <span className="sr-only">{authorOf(r) === 'me' ? '나' : r.author}의 글: </span>
                          {r.memo}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="news__note">이번 주 다른 소식은 아직 없어요.</p>
              )}
            </section>
          )}

          <div className="news__badges">
            <Badge>D+{dday(room.anniversary, today)}</Badge>
            <Badge tone="outline">이번 주 {count}편</Badge>
          </div>
        </>
      )}

      <BottomNav current="news" onNavigate={tab} />
    </div>
  );
}

/** 1면: 손글씨 헤드라인(긴 글은 접기) + 왼쪽 폴라로이드 + 오른쪽 기사 */
function Front({ r, author, sameDay, authorOf, onOpen, onAlbum }: {
  r: Receipt;
  author: 'me' | 'partner';
  sameDay: Receipt[];
  authorOf: (r: Receipt) => 'me' | 'partner';
  onOpen: (r: Receipt) => void;
  onAlbum: () => void;
}) {
  const headId = useId();
  const { ref, open, toggle, showToggle } = useLineClamp<HTMLSpanElement>(r.memo);
  const who = author === 'me' ? '나' : r.author;
  const hasPhoto = !!r.photo.src;
  const day = weekdayOf(r.date);

  return (
    <>
      <button type="button" className={`news-headline news-headline--${author}`} onClick={() => onOpen(r)}>
        {/* 단추 안에는 <p>를 못 넣어서 span (CSS에서 block) */}
        <span ref={ref} id={headId} className={`news-headline__text${open ? ' news-headline__text--open' : ''}`} style={{ '--clamp': 3 } as CSSProperties}>
          <span className="sr-only">{who}의 글: </span>
          {r.memo}
        </span>
        <span className="sr-only"> 영수증 보기</span>
      </button>
      {showToggle && (
        <button type="button" className="news__more" aria-expanded={open} aria-controls={headId} onClick={toggle}>
          {open ? '접기' : '더 보기'}
        </button>
      )}

      <div className={`news-front${hasPhoto ? '' : ' news-front--text'}`}>
        {hasPhoto && (
          <div className="news-front__photo">
            <Polaroid src={r.photo.src} alt={r.photo.label} tilt={-3} width={140} tape="top" onClick={onAlbum} clickLabel="사진첩 열기" />
          </div>
        )}
        <div className="news-front__article">
          <p className="news-front__meta">
            {mdText(r.date)} {WEEKDAY_KO[day]}
            {r.place && <> · {r.place}</>}
          </p>
          {r.mood && <p className="news-front__body">이날 기분은 ‘{MOOD_NAMES[r.mood]}’.</p>}
          {sameDay.map((s) => (
            <button key={s.id} type="button" className={`news-front__more-entry news-front__more-entry--${authorOf(s)}`} onClick={() => onOpen(s)}>
              <span className="sr-only">{authorOf(s) === 'me' ? '나' : s.author}의 같은 날 글: </span>
              {s.memo}
            </button>
          ))}
          <p className="news-front__byline">글 · {r.author}</p>
        </div>
      </div>
    </>
  );
}
