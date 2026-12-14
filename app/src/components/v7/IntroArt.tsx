/* 온보딩 소개 그림 네 장 (2026-12-14 사용자 요청: 연필·펜 판화 느낌, 우선 코드로 그린 대신용).
   세로 3:4(300×400), 잉크색 선 + 빗금. 나중에 진짜 그림이 생기면 이 파일만 바꾼다. */
import type { ReactNode } from 'react';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 빗금 무늬: 옅은 빗금(l), 진한 빗금(d), 엇갈린 빗금(x), 가로줄(h) */
function Hatch({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}-l`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="5" stroke="currentColor" strokeWidth="0.6" />
      </pattern>
      <pattern id={`${id}-d`} width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="2.6" stroke="currentColor" strokeWidth="0.8" />
      </pattern>
      <pattern id={`${id}-x`} width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="3.4" stroke="currentColor" strokeWidth="0.6" />
        <line x1="0" y1="0" x2="3.4" y2="0" stroke="currentColor" strokeWidth="0.6" />
      </pattern>
      <pattern id={`${id}-h`} width="4" height="3" patternUnits="userSpaceOnUse">
        <line x1="0" y1="1.5" x2="4" y2="1.5" stroke="currentColor" strokeWidth="0.6" />
      </pattern>
    </defs>
  );
}

function Frame({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 300 400" className="h-full w-full text-ink" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <Hatch id={id} />
      {children}
    </svg>
  );
}

/** 바닥(탁자) 선: 굵은 선 + 아래 가로 빗금 */
const Ground = ({ id, y }: { id: string; y: number }) => (
  <g>
    <line x1="18" y1={y} x2="282" y2={y} strokeWidth="1.6" />
    <rect x="18" y={y + 3} width="264" height="10" fill={`url(#${id}-h)`} stroke="none" />
  </g>
);

/** 1. 오늘을 사진 한 장으로: 옛날 카메라와 막 나온 사진 */
function Camera() {
  const id = 'ia1';
  return (
    <Frame id={id}>
      {/* 사진 한 장 (카메라 뒤에서 위로) */}
      <g transform="rotate(9 205 120)">
        <rect x="150" y="52" width="112" height="132" className="fill-paper" />
        <rect x="160" y="62" width="92" height="88" fill={`url(#${id}-l)`} />
        <circle cx="228" cy="84" r="10" className="fill-paper" />
        <path d="M160 132 Q185 108 206 126 T252 118 V150 H160 Z" fill={`url(#${id}-x)`} />
      </g>
      {/* 카메라 */}
      <rect x="96" y="150" width="52" height="24" className="fill-paper" />
      <rect x="192" y="156" width="30" height="18" fill={`url(#${id}-d)`} />
      <rect x="58" y="172" width="184" height="112" rx="6" className="fill-paper" />
      <rect x="58" y="200" width="184" height="58" fill={`url(#${id}-x)`} stroke="none" />
      <line x1="58" y1="200" x2="242" y2="200" />
      <line x1="58" y1="258" x2="242" y2="258" />
      <rect x="214" y="176" width="24" height="104" fill={`url(#${id}-l)`} stroke="none" />
      <circle cx="150" cy="229" r="44" className="fill-paper" />
      <circle cx="150" cy="229" r="44" />
      <circle cx="150" cy="229" r="35" fill={`url(#${id}-l)`} />
      <circle cx="150" cy="229" r="25" fill={`url(#${id}-d)`} />
      <circle cx="150" cy="229" r="12" fill={`url(#${id}-x)`} />
      <path d="M138 218 a14 14 0 0 1 10 -5" strokeWidth="2.4" className="stroke-paper" />
      <circle cx="82" cy="186" r="5" />
      <Ground id={id} y={286} />
    </Frame>
  );
}

/** 2. 서로의 하루에 답해요: 마주 본 두 집 창문 사이를 오가는 편지와 하트 */
function Houses() {
  const id = 'ia2';
  const house = (x: number, flip: boolean) => {
    const w = 96;
    const win = range(3).flatMap((r) => range(2).map((c) => ({ x: x + 16 + c * 40, y: 190 + r * 52 })));
    const lit = win[flip ? 0 : 1];
    return (
      <g>
        <path d={`M${x} 170 L${x + w / 2} 112 L${x + w} 170 Z`} fill={`url(#${id}-x)`} />
        <rect x={x + w / 2 - 8} y="128" width="16" height="22" className="fill-paper" />
        <circle cx={x + w / 2} cy="139" r="5" />
        <rect x={x} y="170" width={w} height="160" fill={`url(#${id}-l)`} />
        <line x1={x - 4} y1="170" x2={x + w + 4} y2="170" strokeWidth="1.6" />
        {win.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width="24" height="34" className="fill-paper" />
            {p === lit ? null : <rect x={p.x + 3} y={p.y + 3} width="18" height="28" fill={`url(#${id}-d)`} stroke="none" />}
            <line x1={p.x + 12} y1={p.y} x2={p.x + 12} y2={p.y + 34} strokeWidth="0.8" />
            <line x1={p.x} y1={p.y + 17} x2={p.x + 24} y2={p.y + 17} strokeWidth="0.8" />
            <line x1={p.x - 3} y1={p.y + 36} x2={p.x + 27} y2={p.y + 36} />
          </g>
        ))}
      </g>
    );
  };
  return (
    <Frame id={id}>
      {house(18, false)}
      {house(186, true)}
      {/* 두 창문 사이 오가는 길 */}
      <path d="M100 204 C130 150 170 150 200 204" strokeDasharray="3 5" strokeWidth="1" />
      {/* 편지 */}
      <g transform="rotate(-12 150 150)">
        <rect x="134" y="140" width="32" height="22" className="fill-paper" />
        <path d="M134 140 L150 154 L166 140" />
      </g>
      {/* 하트 */}
      <path d="M150 104 c-4 -8 -16 -6 -14 3 c1 6 14 13 14 13 c0 0 13 -7 14 -13 c2 -9 -10 -11 -14 -3 Z" fill={`url(#${id}-d)`} />
      <Ground id={id} y={330} />
    </Frame>
  );
}

/** 3. 이번 주 1면을 골라요: 우리 신문 1면 */
function Newspaper() {
  const id = 'ia3';
  const col = (x: number, y: number, n: number, w: number) =>
    range(n).map((i) => <line key={`${x}-${i}`} x1={x} y1={y + i * 7} x2={x + (i === n - 1 ? w * 0.6 : w)} y2={y + i * 7} strokeWidth="0.7" />);
  return (
    <Frame id={id}>
      <g transform="rotate(-4 150 200)">
        {/* 접힌 아래 장 그림자 */}
        <rect x="52" y="66" width="214" height="292" fill={`url(#${id}-l)`} />
        <rect x="42" y="56" width="214" height="292" className="fill-paper" />
        <text x="149" y="88" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 19px var(--font-serif), Georgia, serif' }}>
          The UriDuri Times
        </text>
        <line x1="54" y1="98" x2="244" y2="98" strokeWidth="1.6" />
        <line x1="54" y1="102" x2="244" y2="102" strokeWidth="0.6" />
        <text x="149" y="114" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '600 7px var(--font-sans), sans-serif', letterSpacing: '0.2em' }}>
          FRONT PAGE
        </text>
        {/* 1면 사진: 나란히 선 두 사람 */}
        <rect x="54" y="122" width="190" height="118" fill={`url(#${id}-x)`} />
        <path d="M54 210 Q110 190 150 204 T244 196 V240 H54 Z" fill={`url(#${id}-d)`} stroke="none" />
        <circle cx="200" cy="150" r="13" className="fill-paper" />
        <g className="fill-paper">
          <circle cx="132" cy="172" r="9" />
          <path d="M120 230 Q120 186 132 184 Q144 186 144 230 Z" />
          <circle cx="160" cy="176" r="8" />
          <path d="M150 230 Q149 192 160 190 Q171 192 171 230 Z" />
        </g>
        {/* 제목 줄과 기사 */}
        <rect x="54" y="250" width="150" height="9" fill="currentColor" stroke="none" />
        {col(54, 272, 9, 56)}
        {col(121, 272, 9, 56)}
        {col(188, 272, 9, 56)}
      </g>
      {/* 고르는 동그라미 */}
      <ellipse cx="146" cy="186" rx="104" ry="74" transform="rotate(-6 146 186)" strokeWidth="1.4" />
    </Frame>
  );
}

/** 4. 한 달이 사진 달력으로: 벽에 걸린 달력, 사진이 붙은 날들, 아래에 연필 */
function Calendar() {
  const id = 'ia4';
  const photo = new Set([2, 6, 9, 13, 17, 20, 24, 27, 31]);
  return (
    <Frame id={id}>
      <circle cx="150" cy="42" r="3.5" fill="currentColor" />
      <path d="M150 42 L84 84 M150 42 L216 84" strokeWidth="0.9" />
      <rect x="54" y="80" width="192" height="236" className="fill-paper" />
      <rect x="54" y="80" width="192" height="48" fill={`url(#${id}-x)`} />
      <rect x="112" y="92" width="76" height="24" className="fill-paper" />
      <text x="150" y="110" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 16px var(--font-serif), Georgia, serif', letterSpacing: '0.12em' }}>
        DEC
      </text>
      {range(35).map((i) => {
        const x = 62 + (i % 7) * 25.5;
        const y = 138 + Math.floor(i / 7) * 34;
        return (
          <g key={i}>
            <rect x={x} y={y} width="22" height="30" strokeWidth="0.7" />
            {photo.has(i) && <rect x={x + 2} y={y + 2} width="18" height="26" fill={`url(#${id}-${i % 2 ? 'd' : 'x'})`} stroke="none" />}
          </g>
        );
      })}
      {/* 연필 */}
      <g transform="rotate(-14 150 352)">
        <rect x="80" y="346" width="120" height="12" fill={`url(#${id}-l)`} />
        <rect x="200" y="346" width="12" height="12" fill={`url(#${id}-x)`} />
        <path d="M80 346 L58 352 L80 358 Z" className="fill-paper" />
        <path d="M58 352 L65 350 L65 354 Z" fill="currentColor" />
      </g>
    </Frame>
  );
}

const ARTS = [Camera, Houses, Newspaper, Calendar];

/** n: 1~4장 */
export function IntroArt({ n }: { n: number }) {
  const Art = ARTS[n - 1] ?? Camera;
  return <Art />;
}
