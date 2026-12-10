// 종이 신문 선(stroke) 아이콘 — 색은 currentColor(부모의 토큰 색)를 따른다. 장식이라 화면 읽기에서는 숨긴다.
import type { ReactNode } from 'react';

type IconProps = { size?: number; stroke?: number };

function Svg({ size = 22, stroke = 1.6, children }: { size?: number; stroke?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/** 홈 (집) — 하단 메뉴 가운데. 신문 아이콘이 '오늘의 기록'과 비슷해 바꿈 (2026-12-03 사용자 요청) */
export const HomeIcon = ({ size, stroke }: IconProps) => (
  <Svg size={size} stroke={stroke}>
    <path d="M4 10.5 12 4l8 6.5" />
    <path d="M6 9v10.5h12V9" />
    <path d="M10 19.5v-5h4v5" />
  </Svg>
);

/** 캘린더 (한 달 달력) */
export const CalendarIcon = ({ size, stroke }: IconProps) => (
  <Svg size={size} stroke={stroke}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    <path d="M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 16.8h.01M12 16.8h.01" strokeWidth={2.4} />
  </Svg>
);

/** 공책 (스티커 다이어리) — 스프링 달린 공책 */
export const NotebookIcon = ({ size, stroke }: IconProps) => (
  <Svg size={size} stroke={stroke}>
    <rect x="6" y="3.5" width="13" height="17" rx="1.5" />
    <path d="M4 7.5h3.5M4 12h3.5M4 16.5h3.5" />
    <path d="M10.5 8h5M10.5 11.5h5" />
  </Svg>
);

/** 다이어리 (펼친 책) */
export const DiaryIcon = ({ size, stroke }: IconProps) => (
  <Svg size={size} stroke={stroke}>
    <path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Z" />
    <path d="M12 6.5v13" />
  </Svg>
);

/** 쓰기 (연필) */
export const WriteIcon = ({ size, stroke }: IconProps) => (
  <Svg size={size} stroke={stroke}>
    <path d="M15.5 4.5 19.5 8.5 9 19H5v-4L15.5 4.5Z" />
    <path d="M13.5 6.5l4 4" />
  </Svg>
);

/** 오늘의 기록 (기사 글 한 장 + 오늘 점) */
export const TodayIcon = ({ size, stroke }: IconProps) => (
  <Svg size={size} stroke={stroke}>
    <path d="M6 4h9l3 3v13H6Z" />
    <path d="M9 11h6M9 14.5h6M9 18h3.5" />
    <circle cx="10" cy="7.5" r="1.3" fill="currentColor" stroke="none" />
  </Svg>
);

/** 설정 (톱니) */
export const SettingsIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="6.5" />
    <path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" />
  </Svg>
);

/** 하트 (하트 라벨 장식) */
export const HeartIcon = ({ size = 14 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 19s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 7a3.8 3.8 0 0 1 7 2.5C19 14.6 12 19 12 19Z" />
  </Svg>
);

/** 오른쪽 화살표 (전체 보기) */
export const ArrowRightIcon = ({ size }: { size?: number }) => (
  <Svg size={size}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);

/** 더하기 (기록하러 가기) */
export const PlusIcon = ({ size = 20 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

/**
 * 하단 메뉴 아이콘 — 메뉴별 아이콘은 여기서만 정한다 (바꿀 때 이 줄만 고치면 됨).
 * 크기·선 굵기도 여기서: 22px, 1.7
 */
export const NAV_ICON_SIZE = 22;
export const NAV_ICON_STROKE = 1.7;
export const NAV_ICONS: Record<'calendar' | 'home' | 'notebook', (p: IconProps) => ReactNode> = {
  calendar: CalendarIcon,
  home: HomeIcon,
  notebook: NotebookIcon,
};
