import { SettingsIcon } from './icons';

/**
 * 신문 헤더: "제 N호 · 날짜" / "발행인 · 우리 둘" → 이중선 → 영문 제호 → 실선 사이 부제
 * 설정은 오른쪽 위 아이콘 단추 (onSettings를 줄 때만)
 */
export function NewsHeader({
  issueNo,
  dateText,
  month,
  week,
  publisher = '우리 둘',
  onSettings,
  mastheadAs: Masthead = 'h1',
}: {
  /** 제 N호 */
  issueNo: number;
  /** 보여 줄 날짜 글자 (예: '2026. 11. 23') */
  dateText: string;
  /** 부제의 "N월 N주차" */
  month: number;
  week: number;
  publisher?: string;
  onSettings?: () => void;
  /** 제호 태그. 화면 제목(h1)이 따로 있으면 'p' */
  mastheadAs?: 'h1' | 'p';
}) {
  return (
    <header className="news-head">
      <div className="news-head__meta">
        <span>제 {issueNo}호 · {dateText}</span>
        <span className="news-head__publisher">
          발행인 · {publisher}
          {onSettings && (
            <button type="button" className="paper-icon-btn" aria-label="설정" onClick={onSettings}>
              <SettingsIcon size={20} />
            </button>
          )}
        </span>
      </div>
      <Masthead className="news-head__masthead">The UriDuri Times</Masthead>
      <p className="news-head__sub">우리 둘이 함께 만드는 주간 신문 · {month}월 {week}주차</p>
    </header>
  );
}
