import type { ReactNode } from 'react';
import { SettingsIcon } from './icons';
import { WEEKDAY_KO, weekdayOf } from './types';
import { todayIso } from '../../lib/dates';

/**
 * 제호 (기획서 6-4 ①, design.md 5장 — 2026-12-03 다듬음)
 * 호수 줄(제N호 · 발행일 · 발행 두 사람, 오른쪽 끝 설정) → "The UriDuri Times"(Playfair Display)
 * → 굵은 선 + 보통 선 한 쌍 → 부제 "우리두리 신문". 하트 같은 기호는 쓰지 않는다
 * 호수 = 사귄 날을 1호로 센 D+ 값
 * back을 주면 속면(일기면)용: 왼쪽에 돌아가기, 오른쪽에 호수·발행만 (날짜는 아래 날짜줄에 있어 뺀다), 제호는 조금 작게 (2026-12-05)
 */
export function NewsHeader({ names, dplus, onSettings, back }: {
  /** [나, 상대] 닉네임. 상대가 아직 없으면 하나만 */
  names: string[];
  dplus: number;
  onSettings?: () => void;
  back?: ReactNode;
}) {
  const iso = todayIso();
  const [y, m, d] = iso.split('-').map(Number);
  const who = names.filter(Boolean).join('·');
  return (
    <header className={`news-head${back ? ' news-head--page' : ''}`}>
      <div className="news-head__meta">
        {back}
        <p className="news-head__folio">
          <span className="news-head__no">제{dplus}호</span>
          {!back && (
            <>
              <span aria-hidden="true"> · </span>
              <span>{y}년 {m}월 {d}일 {WEEKDAY_KO[weekdayOf(iso)]}</span>
            </>
          )}
          {who && (
            <span className="news-head__who">
              <span aria-hidden="true"> · </span>발행 {who}
            </span>
          )}
        </p>
        {onSettings && (
          <button type="button" className="paper-icon-btn" aria-label="설정" onClick={onSettings}>
            <SettingsIcon size={20} />
          </button>
        )}
      </div>
      <h1 className="news-head__masthead">The UriDuri Times</h1>
      <div className="news-head__rules" aria-hidden="true" />
      <p className="news-head__sub">우리두리 신문</p>
    </header>
  );
}
