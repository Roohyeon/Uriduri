// 종이 신문 + 다꾸 공통 컴포넌트 (2026-11-23). 미리보기: 개발 모드에서 /dev/paper
import './paper.css';

export { NewsHeader } from './NewsHeader';
export { DayLabel } from './DayLabel';
export { DayCell } from './DayCell';
export { Polaroid, clampTilt } from './Polaroid';
export { MaskingTape, type TapeCorner } from './MaskingTape';
export { CheckStrip } from './CheckStrip';
export { Badge } from './Badge';
export { BottomNav, type PaperTab } from './BottomNav';
export { useLineClamp } from './useLineClamp';
export { NewsIcon, DiaryIcon, WriteIcon, SettingsIcon, HeartIcon, ArrowRightIcon, PlusIcon } from './icons';
export * from './types';
