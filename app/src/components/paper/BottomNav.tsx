import type { ReactNode } from 'react';
import { DiaryIcon, NewsIcon, WriteIcon } from './icons';

export type PaperTab = 'news' | 'diary' | 'write';

const TABS: { id: PaperTab; name: string; icon: ReactNode }[] = [
  { id: 'news', name: '신문', icon: <NewsIcon /> },
  { id: 'diary', name: '다이어리', icon: <DiaryIcon /> },
  { id: 'write', name: '쓰기', icon: <WriteIcon /> },
];

/**
 * 하단 메뉴: 신문 / 다이어리 / 쓰기. 위에 이중선. 현재 탭은 ink 굵게(aria-current), 나머지는 ink-muted.
 * fixed: 화면 아래에 붙인다 (기본). 미리보기처럼 흐름 안에 둘 때는 false
 */
export function BottomNav({ current, onNavigate, fixed = true }: { current: PaperTab; onNavigate: (tab: PaperTab) => void; fixed?: boolean }) {
  return (
    <nav className={`paper-nav${fixed ? ' paper-nav--fixed' : ''}`} aria-label="주요 메뉴">
      <ul className="paper-nav__list">
        {TABS.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className="paper-nav__btn"
              aria-current={t.id === current ? 'page' : undefined}
              onClick={() => onNavigate(t.id)}
            >
              {t.icon}
              <span>{t.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
