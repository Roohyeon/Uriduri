import { NAV_ICON_SIZE, NAV_ICON_STROKE, NAV_ICONS } from './icons';

export type PaperTab = 'news' | 'diary' | 'write';

/** 메뉴 순서·이름. 아이콘은 icons.tsx의 NAV_ICONS에서만 정한다 */
const TABS: { id: PaperTab; name: string }[] = [
  { id: 'news', name: '신문' },
  { id: 'diary', name: '다이어리' },
  { id: 'write', name: '쓰기' },
];

/**
 * 하단 메뉴: 화면 아래에 떠 있는 알약 캡슐 (2026-11-23). 아이콘만 보이고 이름은 aria-label로.
 * 선택된 메뉴는 paper 알약(64×48) + ink 아이콘, 나머지는 48×48 + paper 아이콘.
 * fixed: 화면 아래에 띄운다 (기본). 미리보기처럼 흐름 안에 둘 때는 false
 * 떠 있는 메뉴에 내용이 가리지 않게, 이 메뉴를 쓰는 화면은 맨 아래 여백을 var(--nav-clearance)로 둔다
 */
export function BottomNav({ current, onNavigate, fixed = true }: { current: PaperTab; onNavigate: (tab: PaperTab) => void; fixed?: boolean }) {
  return (
    <nav className={`paper-nav${fixed ? ' paper-nav--fixed' : ''}`} aria-label="하단 메뉴">
      <ul className="paper-nav__list">
        {TABS.map((t) => {
          const Icon = NAV_ICONS[t.id];
          return (
            <li key={t.id}>
              <button
                type="button"
                className="paper-nav__btn"
                aria-label={t.name}
                aria-current={t.id === current ? 'page' : undefined}
                onClick={() => onNavigate(t.id)}
              >
                <Icon size={NAV_ICON_SIZE} stroke={NAV_ICON_STROKE} />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
