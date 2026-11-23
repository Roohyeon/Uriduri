import { useMemo, useState } from 'react';
import { coverStore, enDate, newestFirst, resolveCover } from '../lib/cover';
import type { BoardData, Nav, Session } from '../App';
import './CoverScreen.css';

/*
 * 홈 대표 사진 고르기 (2026-11-23), 주소 /cover — 홈의 연필 단추에서 연다
 * 사진 있는 기록(지금은 모든 영수증에 사진이 있다)을 최신순으로 보여 주고, 누르면 대표로 정하고 홈으로 돌아간다.
 * ⚠ 고른 기록은 이 기기에만 저장 → 상대 화면에는 안 보인다 (lib/cover.ts 참고)
 */
export function CoverScreen({ session, board, nav }: { session: Session; board: BoardData; nav: Nav }) {
  const roomId = session.room!.id;
  const me = session.user!.id;
  const view = useMemo(() => new Map(board.receipts.map((r) => [r.id, r])), [board.receipts]);
  const items = useMemo(() => newestFirst(board.records).filter((rec) => view.has(rec.id)), [board.records, view]);
  const current = resolveCover(items, coverStore.get(roomId, me))?.id;

  const pick = (id: string) => {
    coverStore.set(roomId, me, id);
    nav({ name: 'news' });
  };

  return (
    <main className="cover-pick">
      <button type="button" className="cover-pick__back" onClick={() => nav({ name: 'news' })}>← 홈으로</button>
      <h1 className="cover-pick__title">대표 사진 고르기</h1>

      {board.status === 'loading' && !items.length ? (
        <p className="cover-pick__note" aria-busy="true">사진을 불러오고 있어요</p>
      ) : !items.length ? (
        <p className="cover-pick__note">아직 사진이 있는 기록이 없어요.</p>
      ) : (
        <ul className="cover-pick__grid">
          {items.map((rec) => {
            const r = view.get(rec.id)!;
            return (
              <li key={rec.id}>
                <button
                  type="button"
                  className={`cover-pick__item${rec.id === current ? ' cover-pick__item--current' : ''}`}
                  aria-pressed={rec.id === current}
                  onClick={() => pick(rec.id)}
                >
                  <Thumb src={r.photo.src} />
                  <span className="cover-pick__date">{enDate(r.date)}</span>
                  <span className="sr-only">, {r.photo.label}. {r.memo}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

function Thumb({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className="cover-pick__img cover-pick__img--missing" aria-hidden="true">사진 없음</span>;
  return <img src={src} alt="" className="cover-pick__img" onError={() => setFailed(true)} />;
}
