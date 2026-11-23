import { useId } from 'react';

/**
 * 체크 띠: ink·paper 체크무늬 가로 띠(높이 12~14px). 칸 높이 = 띠 높이의 절반, 2줄.
 * 그라데이션 없이 SVG 무늬로 그린다. 장식이라 화면 읽기에서는 숨긴다.
 */
export function CheckStrip({ height = 12 }: { height?: 12 | 13 | 14 }) {
  const id = `check-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`; // url(#…)에 쓸 수 있는 글자만
  const s = height / 2;
  return (
    <svg className="check-strip" width="100%" height={height} aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={s * 2} height={height} patternUnits="userSpaceOnUse">
          <rect width={s} height={s} style={{ fill: 'var(--color-ink)' }} />
          <rect x={s} y={s} width={s} height={s} style={{ fill: 'var(--color-ink)' }} />
        </pattern>
      </defs>
      <rect width="100%" height={height} style={{ fill: 'var(--color-paper)' }} />
      <rect width="100%" height={height} fill={`url(#${id})`} />
    </svg>
  );
}
