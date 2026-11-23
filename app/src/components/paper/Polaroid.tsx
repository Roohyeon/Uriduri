import type { CSSProperties } from 'react';
import { MaskingTape, type TapeCorner } from './MaskingTape';

/** 기울기는 -3도~4도 안에서만 */
export const clampTilt = (deg: number) => Math.min(4, Math.max(-3, deg));

/**
 * 폴라로이드: 흰 틀(아래 여백이 더 넓음) + photo-border 테두리, -3~4도 기울임.
 * src가 없으면 사진 자리(pink)만 보인다. onClick을 주면 단추가 된다.
 */
export function Polaroid({
  src,
  alt,
  tilt = 0,
  width = 120,
  caption,
  tape,
  onClick,
  clickLabel,
}: {
  src?: string;
  /** 사진 설명 (화면 읽기). 장식용 빈 사진 자리면 '' */
  alt: string;
  tilt?: number;
  /** 틀 바깥 너비(px) */
  width?: number;
  /** 아래 여백에 쓰는 손글씨 한 줄 */
  caption?: string;
  /** 위 모서리에 마스킹테이프 */
  tape?: TapeCorner;
  onClick?: () => void;
  /** 단추일 때 무엇을 여는지 (예: '사진첩 열기') */
  clickLabel?: string;
}) {
  const style = { '--tilt': `${clampTilt(tilt)}deg`, width } as CSSProperties;
  const body = (
    <>
      {src ? <img className="polaroid__photo" src={src} alt={alt} /> : <span className="polaroid__photo polaroid__photo--empty" role={alt ? 'img' : undefined} aria-label={alt || undefined} />}
      {caption && <span className="polaroid__caption">{caption}</span>}
      {tape && <MaskingTape corner={tape} />}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className="polaroid polaroid--button" style={style} onClick={onClick} aria-label={clickLabel ? `${clickLabel}${alt ? ` — ${alt}` : ''}` : undefined}>
        {body}
      </button>
    );
  }
  return <span className="polaroid" style={style}>{body}</span>;
}
