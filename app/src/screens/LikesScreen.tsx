import { useMemo, useRef } from 'react';
import type { Receipt } from '../data';
import { useSwipe } from '../lib/useSwipe';
import { slideTo } from '../lib/motion';
import { BottomNav, type PaperTab } from '../components/paper';
import { NickPill, longKo } from '../components/diary/DayArticle';
import { DiaryMasthead, openNotebook } from './diaryShared';
import type { BoardData, Nav, Session } from '../App';
import './DiaryScreen.css';
import './NewsScreen.css';

/*
 * 찜 목록 (기획서 5장·6-1, design.md 5장, 2026-12-03), 주소 /likes — 예전 사진첩 자리
 * - 둘 중 누구라도 찜한 기사 글을 최근 찜한 순으로 한 줄씩: 정사각 사진 + 제목 + 날짜 + 찜한 사람 닉네임 알약
 * - 누르면 기사 글 상세. 비어 있으면 점선 빈 틀
 */
export function LikesScreen({ session, board, nav, onOpen }: { session: Session; board: BoardData; nav: Nav; onOpen: (r: Receipt) => void }) {
  const room = session.room!;
  const liked = useMemo(
    () => board.receipts
      .filter((r) => r.likes.length > 0)
      .sort((a, b) => Math.max(...b.likes.map((l) => l.at)) - Math.max(...a.likes.map((l) => l.at))),
    [board.receipts],
  );
  const member = (id: string) => room.members.find((m) => m.id === id);
  const tab = (t: PaperTab) => {
    if (t === 'calendar') slideTo('prev', () => nav({ name: 'calendar' }));
    if (t === 'home') slideTo('prev', () => nav({ name: 'news' }));
    if (t === 'notebook') openNotebook(nav);
  };
  const root = useRef<HTMLDivElement>(null);
  useSwipe(root, { onRight: () => slideTo('prev', () => nav({ name: 'news' })) });
  const loading = board.status === 'loading' && !board.records.length;

  return (
    <div ref={root} className="diary dlikes">
      <DiaryMasthead
        title="Likes"
        sub="찜 목록"
        meta={<button type="button" className="dmast__back" onClick={() => slideTo('prev', () => nav({ name: 'news' }))}>‹ 신문</button>}
      />
      <div className="dlikes__scroll">
        {loading ? (
          <div className="dlikes__empty" aria-busy="true"><span className="sr-only">찜 목록을 불러오고 있어요</span></div>
        ) : !liked.length ? (
          <div className="dlikes__empty">찜 하트를 누른 기사 글이 여기에 모여요</div>
        ) : (
          <ul className="sched__list dlikes__list">
            {liked.map((r) => (
              <li key={r.id}>
                <button type="button" className="dlikes__row" onClick={() => onOpen(r)}>
                  <span className="sched__thumb" aria-hidden="true">{r.photo.src && <img src={r.photo.src} alt="" />}</span>
                  <span className="sched__body">
                    <span className="sched__line sched__line--title">{r.memo}</span>
                    <span className="sched__who">{longKo(r.date)} · {r.author}</span>
                  </span>
                  <span className="dlikes__pills">
                    <span className="sr-only">찜한 사람: </span>
                    {r.likes.map((l) => {
                      const mm = member(l.userId);
                      return <NickPill key={l.userId} name={mm?.nickname ?? '알 수 없음'} gender={mm?.gender} />;
                    })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <BottomNav onNavigate={tab} />
    </div>
  );
}
