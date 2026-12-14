/* 온보딩 소개 그림 네 장 (2026-12-14 사용자 요청: 연필·펜 판화 느낌, 우선 코드로 그린 대신용).
   세로 3:4(300×400), 잉크색 선 + 빗금. 빛은 왼쪽 위에서: 오른쪽·아래 면은 진한 빗금, 그림자는 오른쪽 아래로.
   명암과 입체감 (2026-12-14 사용자 요청): 옆면·윗면, 드리운 그림자, 밝은 곳 흰 줄.
   나중에 진짜 그림이 생기면 이 파일만 바꾼다. */
import type { ReactNode } from 'react';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 빗금 무늬 (옅은 → 진한): l 옅은, m 중간, d 진한, x 엇갈린, k 아주 진한 엇갈린, h 가로줄 */
function Hatch({ id }: { id: string }) {
  const one = (name: string, gap: number, w: number, rot = 45) => (
    <pattern id={`${id}-${name}`} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform={`rotate(${rot})`}>
      <line x1="0" y1="0" x2="0" y2={gap} stroke="currentColor" strokeWidth={w} />
    </pattern>
  );
  const cross = (name: string, gap: number, w: number) => (
    <pattern id={`${id}-${name}`} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2={gap} stroke="currentColor" strokeWidth={w} />
      <line x1="0" y1="0" x2={gap} y2="0" stroke="currentColor" strokeWidth={w} />
    </pattern>
  );
  return (
    <defs>
      {/* 4B 연필 (2026-12-14 사용자 요청): 빗금을 굵고 진하게 */}
      {one('l', 5, 0.7)}
      {one('m', 3.4, 0.85)}
      {one('d', 2.4, 1)}
      {cross('x', 3.4, 0.75)}
      {cross('k', 2.2, 0.9)}
      <pattern id={`${id}-h`} width="4" height="3" patternUnits="userSpaceOnUse">
        <line x1="0" y1="1.5" x2="4" y2="1.5" stroke="currentColor" strokeWidth="0.75" />
      </pattern>
      {/* 연필 느낌 (2026-12-14 사용자 요청: 딱딱하지 않게):
          1) 낮은 주파수 노이즈로 선을 아주 살짝만 흔들고
          2) 높은 주파수 노이즈로 종이 결처럼 군데군데 옅게 (흑연 가루 느낌) */}
      <filter id={`${id}-pencil`} x="-3%" y="-3%" width="106%" height="106%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="1" seed="4" result="warp" />
        {/* 흔들림은 아주 조금만 (2026-12-14 사용자 요청: 삐뚤빼뚤하지 않게 올곧게) */}
        <feDisplacementMap in="SourceGraphic" in2="warp" scale="0.6" xChannelSelector="R" yChannelSelector="G" result="wob" />
        {/* 4B: 심이 무르니 가장자리를 아주 살짝 번지게, 종이 결은 굵게 */}
        <feGaussianBlur in="wob" stdDeviation="0.35" result="soft" />
        <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="9" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.2 0 0 0 1.62" result="tooth" />
        <feComposite in="soft" in2="tooth" operator="in" />
      </filter>
    </defs>
  );
}

function Frame({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 300 400" className="h-full w-full" style={{ color: '#2b2926' }} fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
      <Hatch id={id} />
      <g filter={`url(#${id}-pencil)`}>
        {children}
      </g>
    </svg>
  );
}

const F = (id: string, k: string) => `url(#${id}-${k})`;

/** 바닥(탁자) 선: 굵은 선 + 아래 가로 빗금 */
const Ground = ({ id, y }: { id: string; y: number }) => (
  <g>
    <line x1="14" y1={y} x2="286" y2={y} strokeWidth="1.6" />
    <rect x="14" y={y + 3} width="272" height="12" fill={F(id, 'h')} stroke="none" />
  </g>
);

/** 1. 오늘을 사진 한 장으로: 옛날 카메라와 막 나온 사진 */
function Camera() {
  const id = 'ia1';
  return (
    <Frame id={id}>
      {/* 사진 그림자 → 사진 */}
      <g transform="rotate(9 205 120)">
        <rect x="157" y="59" width="112" height="132" fill={F(id, 'd')} stroke="none" />
        <rect x="150" y="52" width="112" height="132" className="fill-paper" />
        <rect x="160" y="62" width="92" height="88" fill={F(id, 'l')} />
        <circle cx="228" cy="84" r="10" className="fill-paper" />
        <path d="M160 132 Q185 108 206 126 T252 118 V150 H160 Z" fill={F(id, 'x')} />
        <path d="M160 142 Q190 126 214 140 T252 136 V150 H160 Z" fill={F(id, 'k')} stroke="none" />
      </g>

      {/* 탁자에 드리운 그림자 */}
      <path d="M60 288 L242 288 L258 274 L292 278 L292 292 L60 292 Z" fill={F(id, 'k')} stroke="none" />

      {/* 위 뷰파인더 상자: 앞면·윗면·옆면 */}
      <path d="M100 150 L110 142 L160 142 L150 150 Z" className="fill-paper" />
      <path d="M100 150 L110 142 L160 142 L150 150 Z" fill={F(id, 'l')} />
      <rect x="100" y="150" width="50" height="22" className="fill-paper" />
      <path d="M150 150 L160 142 L160 164 L150 172 Z" fill={F(id, 'd')} />
      <rect x="110" y="155" width="20" height="10" fill={F(id, 'k')} />
      {/* 플래시 */}
      <path d="M192 156 L200 150 L230 150 L222 156 Z" fill={F(id, 'l')} />
      <rect x="192" y="156" width="30" height="16" className="fill-paper" />
      <rect x="195" y="159" width="24" height="10" fill={F(id, 'x')} />
      <path d="M222 156 L230 150 L230 166 L222 172 Z" fill={F(id, 'd')} />

      {/* 몸통: 윗면 → 옆면 → 앞면 */}
      <path d="M58 172 L74 160 L258 160 L242 172 Z" className="fill-paper" />
      <path d="M58 172 L74 160 L258 160 L242 172 Z" fill={F(id, 'l')} />
      <path d="M242 172 L258 160 L258 272 L242 286 Z" className="fill-paper" />
      <path d="M242 172 L258 160 L258 272 L242 286 Z" fill={F(id, 'k')} />
      <rect x="58" y="172" width="184" height="114" rx="3" className="fill-paper" />
      {/* 가죽띠 + 오른쪽으로 갈수록 어둡게 */}
      <rect x="58" y="200" width="184" height="60" fill={F(id, 'x')} stroke="none" />
      <rect x="196" y="174" width="46" height="110" fill={F(id, 'm')} stroke="none" />
      <rect x="222" y="174" width="20" height="110" fill={F(id, 'd')} stroke="none" />
      <line x1="58" y1="200" x2="242" y2="200" />
      <line x1="58" y1="260" x2="242" y2="260" />
      <rect x="58" y="172" width="184" height="114" rx="3" />
      {/* 밝은 모서리 */}
      <line x1="62" y1="176" x2="150" y2="176" strokeWidth="2" className="stroke-paper" />

      {/* 렌즈 통: 뒤 원(그늘) → 앞 원 → 유리 */}
      <circle cx="154" cy="226" r="47" fill={F(id, 'k')} />
      <circle cx="148" cy="232" r="44" className="fill-paper" />
      <circle cx="148" cy="232" r="44" />
      <path d="M148 188 A44 44 0 0 1 192 232 A44 44 0 0 1 148 276" fill={F(id, 'm')} stroke="none" />
      <circle cx="148" cy="232" r="34" className="fill-paper" />
      <circle cx="148" cy="232" r="34" fill={F(id, 'l')} />
      <circle cx="148" cy="232" r="25" fill={F(id, 'd')} />
      <circle cx="148" cy="232" r="13" fill={F(id, 'k')} />
      <path d="M131 220 A20 20 0 0 1 144 210" strokeWidth="3" className="stroke-paper" />
      <circle cx="137" cy="226" r="2.2" className="fill-paper" stroke="none" />

      {/* 셔터 버튼 */}
      <ellipse cx="82" cy="168" rx="8" ry="3" fill={F(id, 'd')} />
      <circle cx="82" cy="188" r="5" fill={F(id, 'm')} />

      <Ground id={id} y={290} />
    </Frame>
  );
}

/** 2. 서로의 하루에 답해요: 나란히 선 옛 운하 집 두 채, 창문 사이를 오가는 편지와 하트.
    판화 느낌 (2026-12-14 사용자 요청): 벽돌 무늬, 장식 박공, 여러 칸 어두운 창, 기둥과 삼각 장식, 계단 */
function Houses() {
  const id = 'ia2';
  /** 여러 칸 유리창: 어두운 유리 + 흰 창살 + 위 아치 + 창턱 */
  const win = (x: number, y: number, w: number, h: number, cols = 2, rows = 3, arch = false) => (
    <g key={`${x}-${y}`}>
      {arch ? (
        <path d={`M${x - 2} ${y + 1} A${w / 2 + 2} ${w / 2.6} 0 0 1 ${x + w + 2} ${y + 1} Z`} fill={F(id, 'm')} />
      ) : (
        <rect x={x - 3} y={y - 5} width={w + 6} height="4" fill={F(id, 'd')} />
      )}
      <rect x={x} y={y} width={w} height={h} className="fill-paper" />
      <rect x={x} y={y} width={w} height={h} fill={F(id, 'k')} />
      <rect x={x} y={y} width={w} height={h} fill={F(id, 'd')} stroke="none" />
      {range(cols - 1).map((i) => (
        <line key={`c${i}`} x1={x + ((i + 1) * w) / cols} y1={y + 1} x2={x + ((i + 1) * w) / cols} y2={y + h - 1} strokeWidth="1.1" className="stroke-paper" />
      ))}
      {range(rows - 1).map((i) => (
        <line key={`r${i}`} x1={x + 1} y1={y + ((i + 1) * h) / rows} x2={x + w - 1} y2={y + ((i + 1) * h) / rows} strokeWidth="1.1" className="stroke-paper" />
      ))}
      <rect x={x} y={y} width={w} height={h} strokeWidth="0.9" />
      <rect x={x - 3} y={y + h} width={w + 6} height="3" className="fill-paper" strokeWidth="0.8" />
      <rect x={x - 2} y={y + h + 3} width={w + 4} height="2" fill={F(id, 'd')} stroke="none" />
    </g>
  );
  const band = (x1: number, x2: number, y: number) => (
    <g>
      <rect x={x1} y={y} width={x2 - x1} height="5" className="fill-paper" strokeWidth="0.8" />
      <rect x={x1} y={y + 5} width={x2 - x1} height="2.5" fill={F(id, 'd')} stroke="none" />
    </g>
  );
  /* 왼쪽 집: 벽돌, 목 박공(양옆 소용돌이), 맨 위 조개 장식 */
  const L = { x: 18, w: 116 };
  const lm = L.x + L.w / 2; // 76
  /* 오른쪽 집: 밝은 돌, 처마 돌림띠, 삼각 장식, 기둥, 양쪽 계단 */
  const R = { x: 166, w: 116 };
  const rm = R.x + R.w / 2; // 224
  return (
    <Frame id={id}>
      <defs>
        <pattern id={`${id}-b`} width="9" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 0.4H9 M0 2.9H9 M2 0.4V2.9 M6.5 2.9V5.4" stroke="currentColor" strokeWidth="0.45" fill="none" />
        </pattern>
        <pattern id={`${id}-s`} width="18" height="8" patternUnits="userSpaceOnUse">
          <path d="M0 0.4H18 M0 4.4H18 M6 0.4V4.4 M15 4.4V8.4" stroke="currentColor" strokeWidth="0.35" fill="none" />
        </pattern>
      </defs>

      {/* ---------- 왼쪽 집 ---------- */}
      {/* 박공 */}
      <path
        d={`M${L.x} 150 C${L.x} 132 ${L.x + 22} 130 ${lm - 28} 114 L${lm - 24} 114 L${lm - 24} 76 L${lm + 24} 76 L${lm + 24} 114 L${lm + 28} 114 C${L.x + L.w - 22} 130 ${L.x + L.w} 132 ${L.x + L.w} 150 Z`}
        className="fill-paper"
      />
      <path
        d={`M${L.x} 150 C${L.x} 132 ${L.x + 22} 130 ${lm - 28} 114 L${lm - 24} 114 L${lm - 24} 76 L${lm + 24} 76 L${lm + 24} 114 L${lm + 28} 114 C${L.x + L.w - 22} 130 ${L.x + L.w} 132 ${L.x + L.w} 150 Z`}
        fill={F(id, 'b')}
      />
      {/* 소용돌이 장식 */}
      {[lm - 28, lm + 28].map((cx, i) => (
        <g key={cx}>
          <circle cx={cx} cy="118" r="5" className="fill-paper" />
          <path d={`M${cx} 118 m-3 0 a3 3 0 1 ${i ? 0 : 1} 3 -3 a2 2 0 1 ${i ? 0 : 1} -2 2`} strokeWidth="0.8" />
          <path d={`M${cx + (i ? 6 : -6)} 132 q${i ? 6 : -6} -6 ${i ? 2 : -2} -12`} strokeWidth="0.8" />
        </g>
      ))}
      {/* 조개 모양 꼭대기 */}
      <path d={`M${lm - 27} 77 A27 20 0 0 1 ${lm + 27} 77 Z`} className="fill-paper" />
      {range(9).map((i) => {
        const a = Math.PI * (i / 8);
        return <line key={i} x1={lm} y1="77" x2={lm - Math.cos(a) * 25} y2={77 - Math.sin(a) * 18} strokeWidth="0.7" />;
      })}
      <path d={`M${lm - 27} 77 A27 20 0 0 1 ${lm + 27} 77 Z`} strokeWidth="1.1" />
      <rect x={lm - 28} y="76" width="56" height="5" fill={F(id, 'd')} />
      {/* 박공 창과 짐 올리는 들보 */}
      {win(lm - 11, 88, 22, 20, 2, 2, true)}
      <line x1={lm} y1="82" x2={lm} y2="86" strokeWidth="2" />
      {/* 벽 */}
      <rect x={L.x} y="150" width={L.w} height="190" className="fill-paper" />
      <rect x={L.x} y="150" width={L.w} height="190" fill={F(id, 'b')} />
      <rect x={L.x} y="150" width={L.w} height="190" fill={F(id, 'l')} stroke="none" />
      <rect x={L.x + L.w - 10} y="151" width="9" height="188" fill={F(id, 'm')} stroke="none" />
      <rect x={L.x} y="150" width={L.w} height="190" />
      {band(L.x - 3, L.x + L.w + 3, 146)}
      {[L.x + 12, lm - 11, L.x + L.w - 34].map((x) => win(x, 162, 22, 36))}
      {band(L.x, L.x + L.w, 208)}
      {[L.x + 12, lm - 11, L.x + L.w - 34].map((x) => win(x, 222, 22, 36))}
      {band(L.x, L.x + L.w, 268)}
      {[L.x + 12, L.x + L.w - 34].map((x) => win(x, 284, 22, 32, 2, 2))}
      {/* 아치 문과 돌계단 */}
      <path d={`M${lm - 12} 340 V298 A12 12 0 0 1 ${lm + 12} 298 V340 Z`} className="fill-paper" />
      <path d={`M${lm - 12} 340 V298 A12 12 0 0 1 ${lm + 12} 298 V340 Z`} fill={F(id, 'k')} />
      <path d={`M${lm - 15} 340 V298 A15 15 0 0 1 ${lm + 15} 298 V340`} strokeWidth="1.2" />
      <line x1={lm} y1="286" x2={lm} y2="340" strokeWidth="0.8" className="stroke-paper" />

      {/* ---------- 오른쪽 집 ---------- */}
      {/* 굴뚝과 지붕 */}
      {[R.x + 24, R.x + R.w - 32].map((x) => (
        <g key={x}>
          <rect x={x} y="86" width="9" height="22" className="fill-paper" />
          <rect x={x} y="86" width="9" height="22" fill={F(id, 's')} />
          <rect x={x + 5} y="87" width="3.5" height="20" fill={F(id, 'd')} stroke="none" />
          <rect x={x - 2} y="83" width="13" height="4" fill={F(id, 'm')} />
        </g>
      ))}
      <path d={`M${R.x + 4} 136 L${R.x + 18} 102 L${R.x + R.w - 18} 102 L${R.x + R.w - 4} 136 Z`} className="fill-paper" />
      <path d={`M${R.x + 4} 136 L${R.x + 18} 102 L${R.x + R.w - 18} 102 L${R.x + R.w - 4} 136 Z`} fill={F(id, 'h')} />
      <path d={`M${R.x + R.w - 40} 102 L${R.x + R.w - 18} 102 L${R.x + R.w - 4} 136 L${R.x + R.w - 30} 136 Z`} fill={F(id, 'm')} stroke="none" />
      {/* 벽 */}
      <rect x={R.x} y="140" width={R.w} height="200" className="fill-paper" />
      <rect x={R.x} y="140" width={R.w} height="200" fill={F(id, 's')} />
      <rect x={R.x + R.w - 8} y="141" width="7" height="198" fill={F(id, 'l')} stroke="none" />
      <rect x={R.x} y="140" width={R.w} height="200" />
      {/* 기둥 네 개 */}
      {[R.x + 4, R.x + 39, R.x + 73, R.x + 107].map((x) => (
        <g key={x}>
          <rect x={x} y="150" width="6" height="190" className="fill-paper" strokeWidth="0.7" />
          <rect x={x + 4} y="151" width="2" height="188" fill={F(id, 'm')} stroke="none" />
          <rect x={x - 2} y="148" width="10" height="5" className="fill-paper" strokeWidth="0.8" />
        </g>
      ))}
      {/* 처마 돌림띠 + 이빨 장식 */}
      <rect x={R.x - 4} y="134" width={R.w + 8} height="8" className="fill-paper" />
      <rect x={R.x - 4} y="134" width={R.w + 8} height="8" />
      {range(24).map((i) => (
        <rect key={i} x={R.x - 2 + i * 5} y="142" width="2.6" height="3" fill="currentColor" stroke="none" />
      ))}
      {/* 삼각 장식 */}
      <path d={`M${rm - 34} 136 L${rm} 112 L${rm + 34} 136 Z`} className="fill-paper" />
      <path d={`M${rm - 28} 133 L${rm} 116 L${rm + 28} 133 Z`} fill={F(id, 'l')} strokeWidth="0.7" />
      <ellipse cx={rm} cy="127" rx="9" ry="4" fill={F(id, 'x')} strokeWidth="0.8" />
      <path d={`M${rm - 34} 136 L${rm} 112 L${rm + 34} 136 Z`} strokeWidth="1.3" />
      {/* 창: 위 두 줄은 세 개씩, 아래는 양쪽 두 개 */}
      {[R.x + 13, R.x + 47, R.x + 81].map((x) => win(x, 160, 23, 42, 2, 3))}
      {/* 창 위 장식 띠 */}
      {[R.x + 13, R.x + 47, R.x + 81].map((x) => (
        <path key={`o${x}`} d={`M${x} 210 q5.75 4 11.5 0 q5.75 4 11.5 0`} strokeWidth="0.8" />
      ))}
      {[R.x + 13, R.x + 47, R.x + 81].map((x) => win(x, 220, 23, 40, 2, 3))}
      {[R.x + 13, R.x + 81].map((x) => win(x, 280, 23, 34, 2, 2))}
      {/* 문 + 양쪽으로 오르는 계단과 난간 */}
      <rect x={rm - 9} y="290" width="18" height="34" className="fill-paper" />
      <rect x={rm - 9} y="290" width="18" height="34" fill={F(id, 'k')} />
      <rect x={rm - 12} y="284" width="24" height="5" className="fill-paper" strokeWidth="0.8" />
      <path d={`M${rm - 30} 340 L${rm - 12} 324 H${rm + 12} L${rm + 30} 340 Z`} className="fill-paper" />
      {range(4).map((i) => (
        <line key={i} x1={rm - 30 + i * 4.5} y1={340 - i * 4} x2={rm + 30 - i * 4.5} y2={340 - i * 4} strokeWidth="0.7" />
      ))}
      <path d={`M${rm - 30} 340 L${rm - 12} 324 H${rm + 12} L${rm + 30} 340`} />
      <path d={`M${rm - 32} 330 L${rm - 13} 314 M${rm + 32} 330 L${rm + 13} 314`} strokeWidth="1" />
      {range(5).map((i) => (
        <g key={`b${i}`}>
          <line x1={rm - 30 + i * 4} y1={338 - i * 3.4} x2={rm - 30 + i * 4} y2={330 - i * 3.4} strokeWidth="0.6" />
          <line x1={rm + 30 - i * 4} y1={338 - i * 3.4} x2={rm + 30 - i * 4} y2={330 - i * 3.4} strokeWidth="0.6" />
        </g>
      ))}

      {/* ---------- 두 집 사이: 편지와 하트 ---------- */}
      <path d={`M${lm + 12} 92 C${lm + 40} 34 ${rm - 40} 34 ${rm} 110`} strokeDasharray="2.5 4.5" strokeWidth="0.9" />
      <g transform="rotate(-10 150 54)">
        <rect x="137" y="48" width="30" height="20" fill={F(id, 'd')} stroke="none" />
        <rect x="134" y="44" width="30" height="20" className="fill-paper" />
        <rect x="134" y="44" width="30" height="20" />
        <path d="M134 44 L149 57 L164 44" />
        <path d="M134 64 L145 54 M164 64 L153 54" strokeWidth="0.7" />
      </g>
      <path d="M150 26 c-4 -8 -16 -6 -14 3 c1 6 14 13 14 13 c0 0 13 -7 14 -13 c2 -9 -10 -11 -14 -3 Z" className="fill-paper" />
      <path d="M150 26 c-4 -8 -16 -6 -14 3 c1 6 14 13 14 13 c0 0 13 -7 14 -13 c2 -9 -10 -11 -14 -3 Z" fill={F(id, 'k')} />
      <circle cx="142" cy="24" r="1.8" className="fill-paper" stroke="none" />

      {/* 길: 굵은 선 + 돌바닥 */}
      <line x1="10" y1="340" x2="290" y2="340" strokeWidth="1.6" />
      <rect x="10" y="342" width="280" height="16" fill={F(id, 's')} stroke="none" />
      <rect x="10" y="342" width="280" height="5" fill={F(id, 'd')} stroke="none" />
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
        {/* 책상에 드리운 그림자 → 아래 장 두 겹 */}
        <path d="M60 74 L274 74 L274 366 L60 366 Z" fill={F(id, 'k')} stroke="none" />
        <rect x="50" y="64" width="214" height="292" className="fill-paper" />
        <rect x="50" y="64" width="214" height="292" fill={F(id, 'l')} />
        <rect x="46" y="60" width="214" height="292" className="fill-paper" />
        <rect x="46" y="60" width="214" height="292" />
        {/* 맨 위 장: 오른쪽 아래 모서리가 살짝 말림 */}
        <path d="M42 56 H256 V318 L222 348 H42 Z" className="fill-paper" />
        <path d="M42 56 H256 V318 L222 348 H42 Z" />
        <path d="M256 318 L222 348 L230 318 Z" className="fill-paper" />
        <path d="M256 318 L222 348 L230 318 Z" fill={F(id, 'm')} />
        <path d="M222 348 L230 318 L238 324 Z" fill={F(id, 'k')} stroke="none" />
        {/* 오른쪽 가장자리로 갈수록 살짝 그늘 */}
        <rect x="240" y="57" width="15" height="258" fill={F(id, 'l')} stroke="none" />

        <text x="149" y="88" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 19px var(--font-serif), Georgia, serif' }}>
          The UriDuri Times
        </text>
        <line x1="54" y1="98" x2="244" y2="98" strokeWidth="1.6" />
        <line x1="54" y1="102" x2="244" y2="102" strokeWidth="0.6" />
        <text x="149" y="114" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '600 7px var(--font-sans), sans-serif', letterSpacing: '0.2em' }}>
          FRONT PAGE
        </text>
        {/* 1면 사진: 노을 아래 나란히 선 두 사람 */}
        <rect x="54" y="122" width="190" height="118" fill={F(id, 'l')} />
        <rect x="55" y="123" width="188" height="40" fill={F(id, 'm')} stroke="none" />
        <circle cx="200" cy="158" r="15" className="fill-paper" />
        <circle cx="200" cy="158" r="15" strokeWidth="0.8" />
        <path d="M54 206 Q110 186 150 200 T244 192 V240 H54 Z" fill={F(id, 'x')} />
        <path d="M54 222 Q120 206 170 218 T244 214 V240 H54 Z" fill={F(id, 'k')} stroke="none" />
        {/* 두 사람: 검은 실루엣, 땅에 그림자 */}
        <path d="M144 232 L186 238 L190 234 L150 228 Z" fill={F(id, 'k')} stroke="none" />
        <g fill="currentColor" stroke="none">
          <circle cx="132" cy="176" r="8.5" />
          <path d="M121 232 Q119 190 132 187 Q145 190 143 232 Z" />
          <circle cx="158" cy="180" r="7.5" />
          <path d="M148 232 Q147 195 158 193 Q169 195 168 232 Z" />
          <path d="M141 204 Q146 210 150 204" stroke="currentColor" strokeWidth="3" fill="none" />
        </g>
        {/* 제목 줄과 기사 */}
        <rect x="54" y="250" width="150" height="9" fill="currentColor" stroke="none" />
        {col(54, 272, 9, 56)}
        {col(121, 272, 9, 56)}
        {col(188, 272, 6, 30)}
      </g>
      {/* 고르는 동그라미 (펜으로 두 번 돌린 듯) */}
      <ellipse cx="146" cy="184" rx="106" ry="74" transform="rotate(-6 146 184)" strokeWidth="1.5" />
      <ellipse cx="148" cy="186" rx="102" ry="71" transform="rotate(-3 148 186)" strokeWidth="0.7" />
    </Frame>
  );
}

/** 4. 한 달이 사진 달력으로: 벽에 걸린 달력, 사진이 붙은 날들, 아래에 연필 */
function Calendar() {
  const id = 'ia4';
  const photo = new Set([2, 6, 9, 13, 17, 20, 24, 27, 31]);
  return (
    <Frame id={id}>
      {/* 벽: 아주 옅은 가로줄 */}
      <rect x="14" y="20" width="272" height="322" fill={F(id, 'h')} stroke="none" opacity="0.35" />
      {/* 못과 끈 */}
      <path d="M150 42 L84 84 M150 42 L216 84" strokeWidth="0.9" />
      <circle cx="150" cy="42" r="4" fill="currentColor" />
      <circle cx="148.6" cy="40.6" r="1.2" className="fill-paper" stroke="none" />
      {/* 벽에 드리운 그림자 */}
      <path d="M66 92 L258 92 L258 330 L66 330 Z" fill={F(id, 'k')} stroke="none" />
      {/* 아래로 겹친 장들 */}
      <rect x="57" y="84" width="192" height="240" className="fill-paper" />
      <rect x="57" y="84" width="192" height="240" />
      <rect x="55" y="82" width="192" height="238" className="fill-paper" />
      <rect x="55" y="82" width="192" height="238" />
      {/* 맨 앞 장 */}
      <rect x="52" y="78" width="192" height="236" className="fill-paper" />
      <rect x="52" y="78" width="192" height="236" />
      {/* 머리: 엇갈린 빗금, 오른쪽 끝 더 진하게, 고리 두 개 */}
      <rect x="52" y="78" width="192" height="48" fill={F(id, 'x')} />
      <rect x="214" y="79" width="29" height="46" fill={F(id, 'k')} stroke="none" />
      <rect x="110" y="90" width="76" height="24" className="fill-paper" />
      <rect x="110" y="90" width="76" height="24" />
      <text x="148" y="108" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 16px var(--font-serif), Georgia, serif', letterSpacing: '0.12em' }}>
        DEC
      </text>
      {[84, 212].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="78" rx="5" ry="8" className="fill-paper" />
          <path d={`M${cx - 5} 78 A5 8 0 0 1 ${cx + 5} 78`} strokeWidth="1.4" />
        </g>
      ))}
      {range(35).map((i) => {
        const x = 60 + (i % 7) * 25.5;
        const y = 134 + Math.floor(i / 7) * 34;
        return (
          <g key={i}>
            <rect x={x} y={y} width="22" height="30" strokeWidth="0.7" />
            {photo.has(i) && (
              <g>
                {/* 붙인 사진: 오른쪽 아래 그림자 + 작은 풍경 */}
                <rect x={x + 4} y={y + 4} width="17" height="25" fill={F(id, 'k')} stroke="none" />
                <rect x={x + 2} y={y + 2} width="17" height="25" className="fill-paper" strokeWidth="0.6" />
                <rect x={x + 3.5} y={y + 3.5} width="14" height="16" fill={F(id, i % 2 ? 'm' : 'x')} stroke="none" />
                <circle cx={x + 13} cy={y + 8} r="2.4" className="fill-paper" stroke="none" />
                <path d={`M${x + 3.5} ${y + 19.5} L${x + 9} ${y + 13} L${x + 13} ${y + 17} L${x + 17.5} ${y + 12} V${y + 19.5} Z`} fill="currentColor" stroke="none" />
              </g>
            )}
          </g>
        );
      })}
      {/* 연필: 그림자 → 몸통(위 밝게, 아래 진하게) */}
      <g transform="rotate(-14 150 360)">
        <path d="M66 366 L212 366 L216 372 L72 374 Z" fill={F(id, 'k')} stroke="none" />
        <rect x="80" y="350" width="120" height="12" className="fill-paper" />
        <rect x="80" y="354" width="120" height="4" fill={F(id, 'm')} stroke="none" />
        <rect x="80" y="358" width="120" height="4" fill={F(id, 'k')} stroke="none" />
        <rect x="80" y="350" width="120" height="12" />
        <line x1="84" y1="352" x2="196" y2="352" strokeWidth="1.2" className="stroke-paper" />
        <rect x="200" y="350" width="14" height="12" fill={F(id, 'x')} />
        <line x1="204" y1="350" x2="204" y2="362" strokeWidth="0.8" />
        <path d="M80 350 L58 356 L80 362 Z" className="fill-paper" />
        <path d="M80 350 L58 356 L80 362 Z" />
        <path d="M80 356 L58 356 L80 362 Z" fill={F(id, 'm')} stroke="none" />
        <path d="M58 356 L65 354 L65 358 Z" fill="currentColor" />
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
