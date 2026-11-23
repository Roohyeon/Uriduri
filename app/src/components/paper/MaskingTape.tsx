import type { CSSProperties } from 'react';

export type TapeCorner = 'top-left' | 'top-right' | 'top';

const DEFAULT_TILT: Record<TapeCorner, number> = { 'top-left': -32, 'top-right': 32, top: -4 };

/**
 * 마스킹테이프: 반투명 pink 사각형. 감싼 요소(position: relative) 위 모서리에 살짝 기울여 겹친다.
 * 장식이라 화면 읽기에서는 숨긴다.
 */
export function MaskingTape({ corner = 'top', tilt, width = 56 }: { corner?: TapeCorner; tilt?: number; width?: number }) {
  const style = { '--tilt': `${tilt ?? DEFAULT_TILT[corner]}deg`, width } as CSSProperties;
  return <span className={`tape tape--${corner}`} style={style} aria-hidden="true" />;
}
