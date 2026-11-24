import { useId, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import type { Receipt } from '../data';
import { todayIso } from '../lib/dates';
import { issueNo, weekOfMonth } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { coverStore, enDate, newestFirst, resolveCover } from '../lib/cover';
import { routePath } from '../lib/route';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { ArrowRightIcon, BottomNav, CheckStrip, HeartIcon, NewsHeader, PlusIcon, useLineClamp, WriteIcon, type PaperTab } from '../components/paper';
import type { BoardData, Nav, Session } from '../App';
import { writeToday } from './DiaryScreen';
import './NewsScreen.css';

/*
 * 홈 — 주간 신문 (2026-11-23), 주소 /
 * 신문 헤더 → 날짜 줄 → 대표 사진(화면 너비, 높이 300) → 체크 띠 → "우리의 또 다른 기록" 지그재그 목록 → 하단 메뉴
 * - 대표 사진: 고른 기록, 안 골랐으면 가장 최근 기록. 연필 단추 → 고르기 화면(/cover)
 *   ⚠ 고른 기록은 이 기기에만 저장 → 상대 화면에는 안 보인다 (lib/cover.ts 참고)
 * - 목록: 대표를 뺀 모든 기록, 최신순. 사진 칸 너비 120 고정, 높이는 원본 비율(가로 4:3 · 1:1 · 세로 3:4 등, 200 넘으면 자름)
 *   목록이 비면 줄 모양은 두고 사진 자리에 "아직 다른 기록이 없어요"
 *   글은 4줄 넘으면 접고 "더 보기". 목록 칸 안 스크롤 없음. 쓴 사람은 글자색으로만 (나 ink, 상대 partner) + 화면 읽기용 숨김 글
 * - 연결: 설정 아이콘 → 설정 / 대표 사진 → 사진첩 / 목록 글·사진 → 영수증 상세 / → 화살표 → 영수증 보드(/board)
 *   하단 메뉴 다이어리 → 주간 다이어리(/diary), 쓰기 → 영수증 발행(/new)
 * 예전 홈(자유 꾸미기 보드)은 /decor
 */

/** 홈 목록 한 칸: 화면용 영수증 + 원본 사진 크기(비율용) */
export type HomeItem = { r: Receipt; w: number; h: number };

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
  const weekStartDay = getWeekStart(); // 설정의 한 주 시작 (다이어리와 같은 기준)
  const { month, week } = weekOfMonth(today, weekStartDay);
  const [y, m, d] = today.split('-');

  // 고르는 기준(쓴 시각·사진 크기)은 저장된 영수증(records)에만 있어서 records로 고르고 화면용 receipts와 짝 짓는다
  const { cover, rest } = useMemo(() => {
    const view = new Map(board.receipts.map((r) => [r.id, r]));
    const recs = newestFirst(board.records).filter((rec) => view.has(rec.id));
    const c = resolveCover(recs, coverStore.get(room.id, me));
    const items: HomeItem[] = recs.map((rec) => ({ r: view.get(rec.id)!, w: rec.photoW, h: rec.photoH }));
    return {
      cover: items.find((x) => x.r.id === c?.id),
      rest: items.filter((x) => x.r.id !== c?.id),
    };
  }, [board.records, board.receipts, room.id, me]);

  const tab = (t: PaperTab) => {
    if (t === 'diary') slideTo('next', () => nav({ name: 'diary' }));
    if (t === 'write') writeToday(nav); // 연필 = 오늘 일기면에 바로 쓰기
  };
  const authorOf = (r: Receipt) => (r.authorId === me ? 'me' : 'partner');

  // ← 밀면 다이어리로 (손가락·마우스 끌기). 다이어리 장이 오른쪽에서 밀려 들어온다
  const root = useRef<HTMLDivElement>(null);
  useSwipe(root, { onLeft: () => slideTo('next', () => nav({ name: 'diary' })) });

  return (
    <div ref={root} className="news">
      <NewsHeader issueNo={issueNo(room.anniversary, today, weekStartDay)} dateText={`${y}. ${m}. ${d}`} month={month} week={week} onSettings={() => nav({ name: 'settings' })} />

      {board.status === 'loading' && !board.records.length ? (
        <HomeSkeleton mode="loading" />
      ) : board.status === 'error' && !board.records.length ? (
        <div className="news__empty" role="alert">
          <p className="news__empty-title">신문을 불러오지 못했어요</p>
          <p className="news__note">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
          <button type="button" className="news__btn" onClick={onRefresh}>다시 불러오기</button>
        </div>
      ) : !cover ? (
        <HomeSkeleton mode="empty" onWrite={() => writeToday(nav)} />
      ) : (
        <HomeFeed
          cover={cover}
          rest={rest}
          authorOf={authorOf}
          onOpen={onOpen}
          onAlbum={() => nav({ name: 'album' })}
          onEditCover={() => nav({ name: 'cover' })}
          onAll={() => nav({ name: 'list' })}
        />
      )}

      <BottomNav current="news" onNavigate={tab} />
    </div>
  );
}

/**
 * 대표 사진 + "우리의 또 다른 기록" 목록 — 데이터 없이 받은 값만 그린다 (홈과 /dev/paper 미리보기가 같이 씀)
 */
export function HomeFeed({ cover, rest, authorOf, onOpen, onAlbum, onEditCover, onAll }: {
  cover: HomeItem;
  rest: HomeItem[];
  authorOf: (r: Receipt) => 'me' | 'partner';
  onOpen: (r: Receipt) => void;
  /** 대표 사진 누르기 → 사진첩 */
  onAlbum: () => void;
  /** 연필 → 대표 사진 고르기 */
  onEditCover: () => void;
  /** → 화살표 → 영수증 보드 */
  onAll: () => void;
}) {
  const titleId = useId(); // 미리보기에서 여러 번 그려도 id가 겹치지 않게
  const toAll = (e: MouseEvent) => {
    e.preventDefault(); // 주소는 그대로 두고 앱 안에서 이동 (새 탭 열기는 href로 가능)
    onAll();
  };
  return (
    <>
      <section className="news-cover" aria-label="대표 사진">
        <p className="news-cover__date">
          {enDate(cover.r.date)}
          {cover.r.place && <> · {cover.r.place}</>}
        </p>
        <div className="news-cover__frame">
          <button type="button" className="news-cover__photo" onClick={onAlbum}>
            <Photo src={cover.r.photo.src} alt={cover.r.photo.label} className="news-cover__img" />
            <span className="sr-only">, 사진첩 열기</span>
          </button>
          <span className="news-cover__badge"><HeartIcon size={14} />기억하고 싶은 날</span>
          <button type="button" className="news-cover__edit" aria-label="대표 사진 바꾸기" onClick={onEditCover}>
            <WriteIcon size={20} />
          </button>
        </div>
        <div className="news-cover__strip"><CheckStrip height={12} /></div>
      </section>

      <section className="news-more" aria-labelledby={titleId}>
        <div className="news-more__head">
          <h2 id={titleId} className="news-more__title">우리의 또 다른 기록</h2>
          <a href={routePath({ name: 'list' })} className="news-more__all" aria-label="우리의 또 다른 기록 전체 보기" onClick={toAll}>
            <ArrowRightIcon size={20} />
          </a>
        </div>
        {rest.length ? (
          <ul className="news-more__list" aria-label="기록 목록">
            {rest.map((x, i) => (
              <Row key={x.r.id} item={x} flip={i % 2 === 1} author={authorOf(x.r)} onOpen={onOpen} />
            ))}
          </ul>
        ) : (
          // 기록이 하나뿐: 줄 모양은 그대로 — 점선 사진 자리 1줄 + 안내 글
          <div className="news-more__list">
            <div className="news-row">
              <span className="news-skel__photo" aria-hidden="true" />
              <p className="news-row__body news-skel__next">다음 기록이 여기에 쌓여요</p>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

/**
 * 기록이 없을 때의 홈 틀 — 실제 홈(HomeFeed)과 같은 자리·크기의 와이어프레임 (2026-11-23)
 * - empty: 움직임 없는 틀. 대표 사진 자리 안내 글 + "오늘 글 쓰기", 목록 자리는 흐린 예시 기록 1줄 + "기록하러 가기"
 * - loading: 같은 틀이 깜빡인다(움직임 줄이기 설정이면 멈춤). 화면 읽기에는 "불러오고 있어요"만
 * 막대·빈 상자는 aria-hidden + 누를 수 없게. 예시 기록은 "예시" 표시를 붙이고 화면 읽기에도 예시라고 읽힌다
 */
/** 빈 홈 목록의 예시 기록 — 실제 기록이 아니므로 화면에 "예시" 표시 */
const EXAMPLE = { date: 'Tue, Nov 24', memo: '성수에서 소금빵 먹었다' };

export function HomeSkeleton({ mode, onWrite }: { mode: 'empty' | 'loading'; onWrite?: () => void }) {
  const loading = mode === 'loading';
  return (
    <div className={`news-skel${loading ? ' news-skel--loading' : ''}`} aria-busy={loading || undefined}>
      {loading && <p className="sr-only" role="status">신문을 불러오고 있어요</p>}
      <div className="news-cover">
        {loading ? (
          <p className="news-cover__date" aria-hidden="true"><span className="news-skel__bar news-skel__bar--date" /></p>
        ) : (
          // 빈 상태: 대표 사진 자리 위에 오늘 날짜 (실제 홈의 날짜 줄과 같은 자리·모양)
          <p className="news-cover__date">{enDate(todayIso())}</p>
        )}
        <div className="news-cover__frame">
          <div className="news-skel__cover">
            {!loading && (
              <>
                <p className="news-skel__guide">기억하고 싶은 날의 사진이 여기에 실려요</p>
                <button type="button" className="news__btn" onClick={onWrite}>오늘 글 쓰기</button>
              </>
            )}
          </div>
        </div>
        <div className="news-cover__strip"><CheckStrip height={12} /></div>
      </div>

      <section className="news-more" aria-label={loading ? undefined : '우리의 또 다른 기록'} aria-hidden={loading || undefined}>
        <div className="news-more__head">
          <h2 className="news-more__title">우리의 또 다른 기록</h2>
          {/* 갈 곳이 없어 → 화살표는 숨기되, 자리는 남겨 기록이 생겨도 높이가 안 바뀌게 */}
          <span className="news-more__all news-skel__hidden" aria-hidden="true" />
        </div>
        {loading ? (
          <div className="news-more__list" aria-hidden="true">
            {[3, 2, 3].map((lines, i) => (
              <div key={i} className={`news-row${i % 2 === 1 ? ' news-row--flip' : ''}`}>
                <span className="news-row__photo"><span className="news-skel__photo" /></span>
                <span className="news-row__body">
                  <span className="news-skel__bar news-skel__bar--date" />
                  {Array.from({ length: lines }, (_, j) => (
                    <span key={j} className={`news-skel__bar news-skel__bar--text${j === lines - 1 ? ' news-skel__bar--last' : ''}`} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="news-more__list">
            {/* 1줄: 예시 기록 — 흐리게, 누를 수 없게. 화면 읽기에는 "예시 기록: …"으로만 */}
            <div className="news-row news-skel__example">
              <p className="sr-only">예시 기록: {EXAMPLE.memo}</p>
              <span className="news-row__photo" aria-hidden="true"><span className="news-skel__photo news-skel__photo--pink" /></span>
              <span className="news-row__body" aria-hidden="true">
                <span className="news-row__date">{EXAMPLE.date}<span className="news-skel__tag">예시</span></span>
                <span className="news-row__text">{EXAMPLE.memo}</span>
              </span>
            </div>
            {/* 2줄: 기록하러 가기 (지그재그 둘째 줄 자리) */}
            <div className="news-skel__go">
              <a href={routePath({ name: 'diaryDay', date: todayIso() })} className="news-skel__go-link" onClick={(e) => { e.preventDefault(); onWrite?.(); }}>
                <PlusIcon size={20} />기록하러 가기
              </a>
              <p className="news-skel__go-note">둘의 기록이 여기에 차곡차곡 쌓여요</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** 목록 한 줄: 홀수 줄은 사진 왼쪽, 짝수 줄은 사진 오른쪽(글 오른쪽 정렬) */
function Row({ item: { r, w, h }, flip, author, onOpen }: { item: HomeItem; flip: boolean; author: 'me' | 'partner'; onOpen: (r: Receipt) => void }) {
  const textId = useId();
  const { ref, open, toggle, showToggle } = useLineClamp<HTMLSpanElement>(r.memo);
  const who = author === 'me' ? '나' : r.author;

  return (
    <li className={`news-row news-row--${author}${flip ? ' news-row--flip' : ''}`}>
      {/* 사진도 같은 상세로 — 글 단추와 겹치므로 화면 읽기·탭 이동에서는 뺀다 */}
      <button type="button" className="news-row__photo" tabIndex={-1} aria-hidden="true" onClick={() => onOpen(r)}>
        <Photo src={r.photo.src} alt="" w={w} h={h} className="news-row__img" />
      </button>
      <div className="news-row__body">
        <button type="button" className="news-row__open" onClick={() => onOpen(r)}>
          <span className="news-row__date">{enDate(r.date)}</span>
          {/* 단추 안이라 <p> 대신 span (CSS에서 block) */}
          <span ref={ref} id={textId} className={`news-row__text${open ? ' news-row__text--open' : ''}`} style={{ '--clamp': 4 } as CSSProperties}>
            <span className="sr-only">{who}의 글: </span>
            {r.memo}
          </span>
          <span className="sr-only"> 영수증 보기</span>
        </button>
        {showToggle && (
          <button type="button" className="news__more" aria-expanded={open} aria-controls={textId} onClick={toggle}>
            {open ? '접기' : '더 보기'}
          </button>
        )}
      </div>
    </li>
  );
}

/** 사진 — 주소가 없거나 못 불러오면 같은 자리에 안내 글 */
function Photo({ src, alt, w, h, className }: { src?: string; alt: string; w?: number; h?: number; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={`${className} news-photo-missing`} style={w && h ? { aspectRatio: `${w} / ${h}` } : undefined} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <span aria-hidden="true">사진을 불러오지 못했어요</span>
      </span>
    );
  }
  return <img src={src} alt={alt} width={w} height={h} className={className} onError={() => setFailed(true)} />;
}
