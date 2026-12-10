import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { NAV_ICON_SIZE, NAV_ICON_STROKE, NAV_ICONS } from './icons';

export type PaperTab = 'calendar' | 'home' | 'notebook';

/** 메뉴 순서·이름 (기획서 6-4). 아이콘은 icons.tsx의 NAV_ICONS에서만 정한다
 *  가운데 홈 = 대표화면(이번 주 1면), 오른쪽 = 스티커 다이어리 (2026-12-10 사용자 요청: 예전 '오늘의 기록' 자리).
 *  일기면(Dear Diary)은 캘린더에서 날짜를 눌러 들어간다 */
const TABS: { id: PaperTab; name: string }[] = [
  { id: 'calendar', name: '캘린더' },
  { id: 'home', name: '홈' },
  { id: 'notebook', name: '스티커 다이어리' },
];

/**
 * 직전 화면에서 선택돼 있던 메뉴. 화면마다 메뉴를 새로 그리므로, 새 메뉴는 이 자리에서 시작해
 * 지금 메뉴로 미끄러져 간다 — 처음 자리에서 새로 그려지는 느낌 없이 이어지게 (2026-12-03 사용자 요청)
 */
let lastTab: PaperTab | undefined;

/**
 * 하단 메뉴: 화면 아래에 떠 있는 알약 캡슐 (2026-11-23). 아이콘만 보이고 이름은 aria-label로.
 * 선택된 메뉴는 paper 알약(64×48) + ink 아이콘, 나머지는 48×48 + paper 아이콘.
 * paper 알약은 버튼 뒤의 한 조각(.paper-nav__thumb)이 옆으로 미끄러져 옮겨 간다.
 * fixed: 화면 아래에 띄운다 (기본). 미리보기처럼 흐름 안에 둘 때는 false
 * 떠 있는 메뉴에 내용이 가리지 않게, 이 메뉴를 쓰는 화면은 맨 아래 여백을 var(--nav-clearance)로 둔다
 */
export function BottomNav({ current, onNavigate, fixed = true }: { current?: PaperTab; onNavigate: (tab: PaperTab) => void; fixed?: boolean }) {
  // 보이는 선택 자리: 직전 메뉴에서 시작해 다음 프레임에 지금 메뉴로 옮긴다 (CSS transition이 미끄러짐을 그림)
  const [shown, setShown] = useState<PaperTab | undefined>(() => lastTab ?? current);
  useLayoutEffect(() => {
    lastTab = current;
    if (shown === current) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(current)));
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const idx = TABS.findIndex((t) => t.id === shown);
  return (
    <nav className={`paper-nav${fixed ? ' paper-nav--fixed' : ''}`} aria-label="하단 메뉴">
      <ul className="paper-nav__list">
        {idx >= 0 && <li className="paper-nav__thumb" aria-hidden="true" style={{ '--i': idx } as CSSProperties} />}
        {TABS.map((t) => {
          const Icon = NAV_ICONS[t.id];
          return (
            <li key={t.id}>
              <button
                type="button"
                className={`paper-nav__btn${t.id === shown ? ' is-on' : ''}`}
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
