import type { ReactNode } from 'react';
import { SettingsIcon } from './icons';

/**
 * 제호 (기획서 6-4 ①): "The UriDuri Times"(Playfair Display) → 굵은 선 + 보통 선 한 쌍 → 부제 "우리두리 신문".
 * 제호 위에는 줄을 두지 않는다 — 일기면 'Dear Diary'와 같은 자리에서 시작 (2026-12-09).
 * 설정 톱니는 제호 줄 오른쪽 끝에 겹쳐 둔다.
 */
export function NewsHeader({ onSettings, back }: {
  onSettings?: () => void;
  back?: ReactNode;
}) {
  return (
    <header className={`news-head${back ? ' news-head--page' : ''}`}>
      {/* 제호 위 줄(호수·날짜·발행)은 없앴다 — 제호가 화면 맨 위에 온다. 설정 톱니만 오른쪽 위 구석에 (2026-12-09 사용자 요청) */}
      {back}
      {onSettings && (
        <button type="button" className="paper-icon-btn news-head__settings" aria-label="설정" onClick={onSettings}>
          <SettingsIcon size={20} />
        </button>
      )}
      <h1 className="news-head__masthead">The UriDuri Times</h1>
      <div className="news-head__rules" aria-hidden="true" />
      <p className="news-head__sub">우리두리 신문</p>
    </header>
  );
}
