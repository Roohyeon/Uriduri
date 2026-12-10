import { useMemo, type ReactNode } from 'react';
import type { Receipt } from '../data';
import { todayIso, type IsoDate } from '../lib/dates';
import { slideTo } from '../lib/motion';
import { weekdayOf, WEEKDAY_KO } from '../components/paper';
import type { BoardData, Nav } from '../App';

/*
 * 일기면·캘린더·편성표 블록이 같이 쓰는 것 (2026-12-03, 예전 DiaryScreen에서 옮김)
 */

/** 하단 메뉴 쓰기: 오늘 일기면을 열고 빈 기사 글 틀을 펼친다 (기획서 6-4) */
let draftAt = 0; // 쓰기를 누른 시각 — 화면 넘김(약 0.3초) 뒤 일기면이 열릴 때만 쓴다 (개발 모드에서 두 번 그려도 같게, 시간으로 본다)
export const draftRequested = () => Date.now() - draftAt < 2000;
export const writeToday = (nav: Nav) => {
  draftAt = Date.now();
  slideTo('next', () => nav({ name: 'diaryDay', date: todayIso() }));
};

/** 하단 메뉴 오른쪽 '오늘의 기록': 오늘 일기면을 연다. 글 틀은 저절로 펼치지 않는다 (2026-12-03) */
export const openToday = (nav: Nav) => slideTo('next', () => nav({ name: 'diaryDay', date: todayIso() }));
/** 하단 메뉴 오른쪽 칸: 스티커 다이어리 (2026-12-10) */
export const openNotebook = (nav: Nav) => slideTo('next', () => nav({ name: 'notebook' }));

/** 날짜별 기사 글 (쓴 순서대로) */
export function useEntriesByDate(board: BoardData) {
  return useMemo(() => {
    const map = new Map<IsoDate, Receipt[]>();
    for (const r of board.receipts) map.set(r.date, [...(map.get(r.date) ?? []), r]);
    for (const list of map.values()) list.sort((a, b) => a.createdAt - b.createdAt);
    return map;
  }, [board.receipts]);
}

/** 11월 23일 월요일 */
export const longLabel = (iso: IsoDate) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${m}월 ${d}일 ${WEEKDAY_KO[weekdayOf(iso)]}`;
};

/** 신문 속면 머리 (design.md 5장, 2026-12-03 다듬음): 위 줄(meta) → 영어 면 표지(작게, 대문자) → 한국어 면 이름(크게) → 보통 선. 왼쪽 정렬 */
/** sub가 없으면 영어 표지가 그 면의 제목(h1)이 된다 (캘린더, 2026-12-10) */
export function DiaryMasthead({ title, sub, meta }: { title: string; sub?: string; meta?: ReactNode }) {
  return (
    <header className="dmast">
      {meta !== undefined && <div className="dmast__meta">{meta}</div>}
      <div className="dmast__flag">
        {sub ? (
          <>
            <span className="dmast__kicker" aria-hidden="true">{title.toUpperCase()}</span>
            <h1 className="dmast__title">{sub}</h1>
          </>
        ) : (
          <h1 className="dmast__kicker">{title.toUpperCase()}</h1>
        )}
      </div>
    </header>
  );
}
