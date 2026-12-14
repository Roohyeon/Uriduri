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

/** 작은 운하 집 줄 (사진·달력·신문 속 풍경). base: 땅 높이 */
function townRow(id: string, x: number, base: number, w: number, h: number, n: number) {
  const hw = w / n;
  return (
    <g strokeWidth="0.6">
      {range(n).map((i) => {
        const hx = x + i * hw;
        const hh = h * (0.62 + 0.38 * (((i * 37) % 5) / 4));
        const top = base - hh;
        const peak = top - hw * 0.5;
        const step = i % 3 === 1;
        const roof = step
          ? `L${hx + hw * 0.2} ${top} V${top - hw * 0.18} H${hx + hw * 0.35} V${peak} H${hx + hw * 0.65} V${top - hw * 0.18} H${hx + hw * 0.8} V${top}`
          : `L${hx + hw / 2} ${peak}`;
        const d = `M${hx} ${base} V${top} ${roof} L${hx + hw} ${top} V${base} Z`;
        const rows = Math.max(1, Math.floor((hh - 4) / 8));
        return (
          <g key={i}>
            <path d={d} className="fill-paper" />
            <path d={d} fill={F(id, i % 2 ? 'm' : 'l')} />
            {range(rows).flatMap((r) =>
              range(2).map((c) => (
                <rect key={`${r}-${c}`} x={hx + hw * (0.2 + c * 0.38)} y={top + 3 + r * 8} width={hw * 0.22} height="4.4" fill="currentColor" stroke="none" />
              )),
            )}
          </g>
        );
      })}
    </g>
  );
}

/** 1. 오늘을 사진 한 장으로: 옛 거리 사진기와 막 뽑은 사진 한 장.
    판화처럼 자세히 (2026-12-14 사용자 요청): 톱니 다이얼, 창 세 개, 가죽 결, 초점 링 눈금, 유리 반사, 끈, 나뭇결 탁자 */
function Camera() {
  const id = 'ia1';
  const cx = 150;
  const cy = 238;
  const knurl = (x: number, y: number, w: number, h: number, n: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.5" className="fill-paper" />
      {range(n).map((i) => (
        <line key={i} x1={x + ((i + 0.5) * w) / n} y1={y + 1.5} x2={x + ((i + 0.5) * w) / n} y2={y + h - 1.5} strokeWidth="0.7" />
      ))}
      <rect x={x + w * 0.68} y={y} width={w * 0.32} height={h} fill={F(id, 'd')} stroke="none" />
      <rect x={x} y={y} width={w} height={h} rx="1.5" />
      <line x1={x + 2} y1={y + 2} x2={x + w * 0.4} y2={y + 2} strokeWidth="1.4" className="stroke-paper" />
    </g>
  );
  const glass = (x: number, y: number, w: number, h: number) => (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.5" className="fill-paper" />
      <rect x={x} y={y} width={w} height={h} rx="1.5" fill={F(id, 'k')} />
      <rect x={x} y={y} width={w} height={h} rx="1.5" fill={F(id, 'd')} stroke="none" />
      <line x1={x + 3} y1={y + h - 4} x2={x + w * 0.45} y2={y + 3} strokeWidth="1.6" className="stroke-paper" />
      <rect x={x} y={y} width={w} height={h} rx="1.5" />
    </g>
  );
  const pol = (r: number, a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  return (
    <Frame id={id}>
      <defs>
        {/* 가죽 결: 작은 점이 엇갈려 찍힌 무늬 */}
        <pattern id={`${id}-v`} width="4" height="3.4" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="0.9" r="0.75" fill="currentColor" stroke="none" />
          <circle cx="3" cy="2.6" r="0.75" fill="currentColor" stroke="none" />
        </pattern>
      </defs>

      {/* ---------- 뒤에 기댄 사진 한 장 ---------- */}
      <g transform="rotate(8 222 96)">
        <rect x="179" y="43" width="92" height="110" fill={F(id, 'k')} stroke="none" />
        <rect x="172" y="36" width="92" height="110" className="fill-paper" />
        <rect x="172" y="36" width="92" height="110" />
        <rect x="179" y="43" width="78" height="74" fill={F(id, 'h')} />
        <circle cx="240" cy="58" r="7" className="fill-paper" strokeWidth="0.7" />
        {townRow(id, 179, 117, 78, 34, 5)}
        <rect x="179" y="43" width="78" height="74" />
        <path d="M184 130 q8 -6 16 0 t16 0" strokeWidth="0.8" />
        <line x1="222" y1="131" x2="250" y2="131" strokeWidth="0.6" />
      </g>

      {/* ---------- 탁자 ---------- */}
      <rect x="10" y="292" width="280" height="56" fill={F(id, 'l')} stroke="none" />
      {[300, 308, 317, 327, 338].map((y, i) => (
        <path key={y} d={`M10 ${y} C${70 + i * 9} ${y - 4} ${150 - i * 6} ${y + 5} ${290} ${y - 1}`} strokeWidth="0.7" />
      ))}
      <ellipse cx="230" cy="318" rx="14" ry="4" strokeWidth="0.7" />
      <ellipse cx="230" cy="318" rx="8" ry="2" strokeWidth="0.6" />
      <line x1="10" y1="292" x2="290" y2="292" strokeWidth="1.8" />
      {/* 탁자 위 그림자 */}
      <path d="M38 292 H264 L298 284 V300 H38 Z" fill={F(id, 'k')} stroke="none" />

      {/* 끈: 왼쪽 고리에서 탁자 위로 늘어짐 */}
      <path d="M38 194 C14 214 12 276 34 300 C54 322 112 324 146 312" strokeWidth="7" />
      <path d="M38 194 C14 214 12 276 34 300 C54 322 112 324 146 312" strokeWidth="4.6" className="stroke-paper" />
      <path d="M38 194 C14 214 12 276 34 300 C54 322 112 324 146 312" strokeWidth="4.6" stroke={F(id, 'm')} />
      <path d="M262 194 C286 214 290 262 282 290" strokeWidth="7" />
      <path d="M262 194 C286 214 290 262 282 290" strokeWidth="4.6" className="stroke-paper" />
      <path d="M262 194 C286 214 290 262 282 290" strokeWidth="4.6" stroke={F(id, 'd')} />

      {/* ---------- 위쪽 부품 ---------- */}
      {knurl(58, 132, 30, 15, 11)}
      <rect x="64" y="147" width="18" height="4" className="fill-paper" strokeWidth="0.8" />
      {knurl(200, 132, 34, 15, 12)}
      <rect x="207" y="147" width="20" height="4" className="fill-paper" strokeWidth="0.8" />
      {/* 셔터 버튼 */}
      <rect x="176" y="138" width="12" height="11" rx="2" className="fill-paper" />
      <rect x="183" y="138" width="5" height="11" fill={F(id, 'd')} stroke="none" />
      <rect x="176" y="138" width="12" height="11" rx="2" />
      <ellipse cx="182" cy="138" rx="5" ry="1.6" className="fill-paper" strokeWidth="0.8" />
      {/* 액세서리 슈 */}
      <rect x="124" y="141" width="44" height="9" className="fill-paper" strokeWidth="0.9" />
      <rect x="128" y="143" width="36" height="5" fill={F(id, 'x')} strokeWidth="0.6" />

      {/* ---------- 몸통 ---------- */}
      <rect x="38" y="148" width="224" height="134" rx="9" className="fill-paper" />
      {/* 윗판(크롬) */}
      <rect x="38" y="148" width="224" height="48" rx="9" fill={F(id, 'l')} stroke="none" />
      <line x1="48" y1="153" x2="200" y2="153" strokeWidth="2" className="stroke-paper" />
      <line x1="38" y1="170" x2="262" y2="170" strokeWidth="0.7" />
      <text x="150" y="164" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '600 6.5px var(--font-serif), Georgia, serif', letterSpacing: '0.32em' }}>
        URIDURI · 35
      </text>
      {/* 앞 창 세 개 */}
      {glass(54, 175, 22, 15)}
      <rect x="90" y="175" width="34" height="15" rx="1.5" className="fill-paper" />
      <rect x="90" y="175" width="34" height="15" rx="1.5" fill={F(id, 'h')} />
      {glass(214, 175, 32, 15)}
      <line x1="38" y1="196" x2="262" y2="196" />
      {/* 가죽 */}
      <rect x="38" y="198" width="224" height="78" fill={F(id, 'v')} stroke="none" />
      <rect x="232" y="198" width="30" height="78" fill={F(id, 'm')} stroke="none" />
      <rect x="38" y="198" width="10" height="78" className="fill-paper" stroke="none" opacity="0.5" />
      <line x1="38" y1="198" x2="262" y2="198" />
      <line x1="38" y1="276" x2="262" y2="276" />
      <rect x="38" y="148" width="224" height="134" rx="9" />
      {/* 끈 고리 */}
      {[34, 260].map((x) => (
        <rect key={x} x={x} y="186" width="6" height="12" rx="2" className="fill-paper" strokeWidth="1" />
      ))}

      {/* ---------- 렌즈 ---------- */}
      <circle cx={cx + 6} cy={cy + 6} r="50" fill={F(id, 'k')} stroke="none" />
      <circle cx={cx} cy={cy} r="50" className="fill-paper" />
      <circle cx={cx} cy={cy} r="50" fill={F(id, 'l')} />
      {/* 초점 링: 톱니 */}
      <circle cx={cx} cy={cy} r="45" className="fill-paper" />
      {range(72).map((i) => {
        const a = (i / 72) * Math.PI * 2;
        const [x1, y1] = pol(38, a);
        const [x2, y2] = pol(45, a);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth="0.6" />;
      })}
      <path d={`M${cx + 45} ${cy} A45 45 0 0 1 ${cx} ${cy + 45} L${cx} ${cy + 38} A38 38 0 0 0 ${cx + 38} ${cy} Z`} fill={F(id, 'd')} stroke="none" />
      <circle cx={cx} cy={cy} r="45" />
      {/* 조리개 링: 눈금과 숫자 */}
      <circle cx={cx} cy={cy} r="38" className="fill-paper" />
      <circle cx={cx} cy={cy} r="38" />
      {['2', '2.8', '4', '5.6', '8', '11', '16'].map((t, i) => {
        const a = Math.PI * (1.15 + i * 0.12);
        const [x, y] = pol(33.5, a);
        const [tx1, ty1] = pol(38, a);
        const [tx2, ty2] = pol(36, a);
        return (
          <g key={t}>
            <line x1={tx1} y1={ty1} x2={tx2} y2={ty2} strokeWidth="0.6" />
            <text x={x} y={y + 1.6} textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '600 4.2px var(--font-sans), sans-serif' }}>
              {t}
            </text>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="30" />
      {/* 유리: 어둡게, 안쪽 동심원, 반사 */}
      <circle cx={cx} cy={cy} r="29" className="fill-paper" />
      <circle cx={cx} cy={cy} r="29" fill={F(id, 'k')} />
      <circle cx={cx} cy={cy} r="29" fill={F(id, 'd')} stroke="none" />
      <circle cx={cx} cy={cy} r="21" strokeWidth="0.7" className="stroke-paper" />
      <circle cx={cx} cy={cy} r="12" fill="currentColor" stroke="none" />
      <path d={`M${cx - 20} ${cy - 8} A21 21 0 0 1 ${cx - 6} ${cy - 21}`} strokeWidth="3.2" className="stroke-paper" />
      <path d={`M${cx + 9} ${cy + 18} A20 20 0 0 0 ${cx + 19} ${cy + 8}`} strokeWidth="1.4" className="stroke-paper" />
      <circle cx={cx - 9} cy={cy - 4} r="2.6" className="fill-paper" stroke="none" />
      <circle cx={cx} cy={cy} r="29" />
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

/** 3. 이번 주 1면을 골라요: 우리 신문 1면과 커피 한 잔.
    판화처럼 자세히 (2026-12-14 사용자 요청): 제호·날짜 줄, 1면 사진(운하 풍경과 두 사람), 사진 설명, 첫 글자 장식 기사, 말린 모서리 */
function Newspaper() {
  const id = 'ia3';
  const col = (x: number, y: number, n: number, w: number, seed: number) =>
    range(n).map((i) => {
      const end = i === n - 1 ? 0.55 : 0.86 + 0.14 * (((i + seed) * 7) % 3) / 2;
      return <line key={`${x}-${i}`} x1={x} y1={y + i * 6} x2={x + w * end} y2={y + i * 6} strokeWidth="0.75" />;
    });
  return (
    <Frame id={id}>
      <g transform="rotate(-3 150 200)">
        {/* 책상 그림자 → 아래 장 두 겹 */}
        <rect x="40" y="48" width="242" height="318" fill={F(id, 'k')} stroke="none" />
        <rect x="34" y="42" width="240" height="318" className="fill-paper" />
        <rect x="34" y="42" width="240" height="318" fill={F(id, 'l')} />
        <rect x="31" y="39" width="240" height="318" className="fill-paper" />
        <rect x="31" y="39" width="240" height="318" />
        {/* 맨 위 장 (오른쪽 아래 말림) */}
        <path d="M28 36 H268 V322 L236 354 H28 Z" className="fill-paper" />
        <path d="M28 36 H268 V322 L236 354 H28 Z" />
        <path d="M268 322 L236 354 L242 326 Z" className="fill-paper" />
        <path d="M268 322 L236 354 L242 326 Z" fill={F(id, 'm')} />
        <path d="M236 354 L242 326 L250 331 Z" fill={F(id, 'k')} stroke="none" />

        {/* 제호 */}
        <text x="38" y="50" fill="currentColor" stroke="none" style={{ font: '600 5.2px var(--font-sans), sans-serif', letterSpacing: '0.12em' }}>
          VOL. I · No. 51
        </text>
        <text x="258" y="50" textAnchor="end" fill="currentColor" stroke="none" style={{ font: '600 5.2px var(--font-sans), sans-serif', letterSpacing: '0.12em' }}>
          PRICE · ONE HEART
        </text>
        <text x="148" y="74" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 23px var(--font-serif), Georgia, serif' }}>
          The UriDuri Times
        </text>
        <line x1="38" y1="82" x2="258" y2="82" strokeWidth="1.8" />
        <line x1="38" y1="85" x2="258" y2="85" strokeWidth="0.6" />
        <text x="148" y="92" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '600 5.2px var(--font-sans), sans-serif', letterSpacing: '0.18em' }}>
          MONDAY, DECEMBER 14, 2026 · OUR WEEK
        </text>
        <line x1="38" y1="96" x2="258" y2="96" strokeWidth="0.6" />
        <text x="148" y="111" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 11px var(--font-serif), Georgia, serif', letterSpacing: '0.06em' }}>
          THIS WEEK’S FRONT PAGE
        </text>

        {/* 1면 사진: 하늘(가로줄) · 해 · 운하 집들 · 물결 · 둑 위 두 사람 */}
        <rect x="38" y="118" width="220" height="118" className="fill-paper" />
        <rect x="38" y="118" width="220" height="70" fill={F(id, 'h')} stroke="none" />
        <circle cx="222" cy="144" r="11" className="fill-paper" strokeWidth="0.8" />
        {range(12).map((i) => {
          const a = (i / 12) * Math.PI * 2;
          return <line key={i} x1={222 + Math.cos(a) * 14} y1={144 + Math.sin(a) * 14} x2={222 + Math.cos(a) * 19} y2={144 + Math.sin(a) * 19} strokeWidth="0.6" />;
        })}
        {townRow(id, 38, 196, 220, 44, 9)}
        <rect x="38" y="196" width="220" height="18" fill={F(id, 'l')} stroke="none" />
        {range(6).map((r) =>
          range(7).map((c) => (
            <line key={`${r}-${c}`} x1={42 + c * 31 + (r % 2) * 12} y1={199 + r * 2.6} x2={56 + c * 31 + (r % 2) * 12} y2={199 + r * 2.6} strokeWidth="0.6" />
          )),
        )}
        <rect x="38" y="214" width="220" height="22" fill={F(id, 'x')} stroke="none" />
        <line x1="38" y1="214" x2="258" y2="214" strokeWidth="1" />
        {/* 두 사람 (손잡고) + 둑 위 그림자 */}
        <path d="M126 236 L166 230 L172 233 L132 239 Z" fill={F(id, 'k')} stroke="none" />
        <g fill="currentColor" stroke="none">
          <circle cx="133" cy="180" r="6.5" />
          <path d="M124 214 L125 196 Q125 188 133 188 Q141 188 141 196 L142 214 Z" />
          <rect x="126" y="213" width="4" height="10" />
          <rect x="136" y="213" width="4" height="10" />
          <circle cx="155" cy="183" r="6" />
          <path d="M146 214 Q147 191 155 190 Q163 191 164 214 Z" />
          <rect x="149" y="213" width="3.6" height="10" />
          <rect x="157" y="213" width="3.6" height="10" />
        </g>
        <path d="M140 203 Q144 207 148 203" strokeWidth="2.6" />
        <rect x="38" y="118" width="220" height="118" />
        <text x="38" y="245" fill="currentColor" stroke="none" style={{ font: 'italic 500 5.6px var(--font-serif), Georgia, serif' }}>
          Two of us, by the canal at dusk.
        </text>

        {/* 기사 세 단: 첫 글자 장식 */}
        <line x1="38" y1="250" x2="258" y2="250" strokeWidth="0.6" />
        <rect x="38" y="256" width="13" height="13" fill="currentColor" stroke="none" />
        <text x="44.5" y="266.5" textAnchor="middle" className="fill-paper" stroke="none" style={{ font: '700 11px var(--font-serif), Georgia, serif' }}>
          W
        </text>
        {col(54, 258, 2, 52, 1)}
        {col(38, 274, 12, 68, 2)}
        <line x1="111" y1="256" x2="111" y2="342" strokeWidth="0.5" />
        <text x="116" y="262" fill="currentColor" stroke="none" style={{ font: '700 7px var(--font-serif), Georgia, serif' }}>
          A walk, a photo
        </text>
        {col(116, 270, 13, 68, 3)}
        <line x1="189" y1="256" x2="189" y2="342" strokeWidth="0.5" />
        <rect x="194" y="256" width="64" height="40" fill={F(id, 'm')} />
        <rect x="200" y="262" width="52" height="28" className="fill-paper" strokeWidth="0.6" />
        <path d="M203 280 q8 -10 16 0 t16 -2 t14 2" strokeWidth="0.7" />
        {col(194, 302, 7, 64, 4)}
      </g>

      {/* 고르는 연필 동그라미 (두 번 돌린 듯) */}
      <ellipse cx="146" cy="182" rx="124" ry="64" transform="rotate(-4 146 182)" strokeWidth="1.5" />
      <ellipse cx="149" cy="184" rx="120" ry="61" transform="rotate(-2 149 184)" strokeWidth="0.7" />

      {/* 커피 한 잔 */}
      <ellipse cx="252" cy="372" rx="36" ry="9" fill={F(id, 'k')} stroke="none" />
      <ellipse cx="246" cy="364" rx="34" ry="9" className="fill-paper" />
      <ellipse cx="246" cy="364" rx="34" ry="9" />
      <ellipse cx="246" cy="364" rx="22" ry="5.5" strokeWidth="0.6" />
      <path d="M226 336 V356 Q226 366 246 366 Q266 366 266 356 V336 Z" className="fill-paper" />
      <path d="M252 340 V364 Q262 362 266 356 V338 Z" fill={F(id, 'd')} stroke="none" />
      <path d="M226 336 V356 Q226 366 246 366 Q266 366 266 356 V336" />
      <path d="M266 341 Q278 341 278 349 Q278 357 266 357" strokeWidth="2.4" />
      <path d="M266 341 Q278 341 278 349 Q278 357 266 357" strokeWidth="0.9" className="stroke-paper" />
      <ellipse cx="246" cy="336" rx="20" ry="5" className="fill-paper" />
      <ellipse cx="246" cy="337" rx="17" ry="3.6" fill={F(id, 'k')} stroke="none" />
      <ellipse cx="246" cy="336" rx="20" ry="5" />
      <path d="M240 326 q-5 -7 0 -13 t0 -13 M250 324 q-5 -7 0 -12 t0 -12" strokeWidth="0.8" />
    </Frame>
  );
}

/** 4. 한 달이 사진 달력으로: 벽에 걸린 12월 달력(용수철, 풍경 판화, 날짜와 붙인 사진, 14일에 하트), 선반 위 4B 연필.
    판화처럼 자세히 (2026-12-14 사용자 요청) */
function Calendar() {
  const id = 'ia4';
  const left = 50;
  const cw = 28.6; // 칸 너비
  const ch = 25; // 칸 높이
  const gy = 192; // 칸 시작
  const lead = 2; // 2026-12-01은 화요일 (일요일 시작 기준 두 칸 비움)
  const photo = new Set([3, 7, 10, 12, 18, 21, 24, 27]);
  return (
    <Frame id={id}>
      {/* 벽지: 옅은 세로줄 */}
      {range(23).map((i) => (
        <line key={i} x1={14 + i * 12.4} y1="14" x2={14 + i * 12.4} y2="336" strokeWidth="0.5" opacity="0.45" />
      ))}
      {/* 못과 끈 */}
      <path d="M150 34 L72 70 M150 34 L228 70" strokeWidth="0.9" />
      <circle cx="150" cy="34" r="4" fill="currentColor" />
      <circle cx="148.6" cy="32.6" r="1.2" className="fill-paper" stroke="none" />
      {/* 벽 그림자 → 아래 장 */}
      <rect x="52" y="76" width="216" height="268" fill={F(id, 'k')} stroke="none" />
      <rect x="46" y="72" width="212" height="266" className="fill-paper" />
      <rect x="46" y="72" width="212" height="266" />
      <rect x="44" y="70" width="212" height="264" className="fill-paper" />
      <rect x="44" y="70" width="212" height="264" />
      {/* 용수철 */}
      {range(20).map((i) => (
        <g key={i}>
          <ellipse cx={54 + i * 10.2} cy="70" rx="2.4" ry="5.5" className="fill-paper" strokeWidth="0.9" />
          <path d={`M${54 + i * 10.2 + 1} 65 A2.4 5.5 0 0 1 ${54 + i * 10.2 + 1} 75`} strokeWidth="1.3" />
        </g>
      ))}
      {/* 위 그림: 운하 풍경 판화 */}
      <rect x="52" y="80" width="196" height="74" fill={F(id, 'h')} />
      <circle cx="90" cy="100" r="8" className="fill-paper" strokeWidth="0.7" />
      <path d="M150 98 q6 -6 12 0 q5 -4 10 1 q6 0 4 5 h-28 q-3 -4 2 -6 Z" className="fill-paper" strokeWidth="0.6" />
      {townRow(id, 52, 140, 196, 42, 8)}
      <rect x="52" y="140" width="196" height="14" fill={F(id, 'x')} stroke="none" />
      {range(4).map((r) => (
        <line key={r} x1={60 + r * 9} y1={144 + r * 2.6} x2={240 - r * 9} y2={144 + r * 2.6} strokeWidth="0.5" strokeDasharray="10 6" className="stroke-paper" />
      ))}
      <rect x="52" y="80" width="196" height="74" />
      {/* 달 이름 */}
      <text x="150" y="172" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 14px var(--font-serif), Georgia, serif', letterSpacing: '0.24em' }}>
        DECEMBER
      </text>
      <text x="246" y="172" textAnchor="end" fill="currentColor" stroke="none" style={{ font: '600 6px var(--font-sans), sans-serif' }}>
        2026
      </text>
      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
        <text key={i} x={left + i * cw + cw / 2} y="186" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 5.6px var(--font-sans), sans-serif' }}>
          {d}
        </text>
      ))}
      {/* 칸: 날짜 숫자, 사진 붙인 날 */}
      {range(35).map((i) => {
        const x = left + (i % 7) * cw;
        const y = gy + Math.floor(i / 7) * ch;
        const day = i - lead + 1;
        const has = day >= 1 && day <= 31;
        return (
          <g key={i}>
            <rect x={x} y={y} width={cw} height={ch} strokeWidth="0.55" />
            {!has && <rect x={x} y={y} width={cw} height={ch} fill={F(id, 'l')} stroke="none" />}
            {has && (
              <text x={x + 2.4} y={y + 6.6} fill="currentColor" stroke="none" style={{ font: '600 5.4px var(--font-sans), sans-serif' }}>
                {day}
              </text>
            )}
            {has && photo.has(day) && (
              <g>
                <rect x={x + 8} y={y + 5} width="18" height="18" fill={F(id, 'k')} stroke="none" />
                <rect x={x + 6} y={y + 3} width="18" height="18" className="fill-paper" strokeWidth="0.6" />
                <rect x={x + 7.5} y={y + 4.5} width="15" height="11" fill={F(id, day % 2 ? 'h' : 'l')} stroke="none" />
                <circle cx={x + 18} cy={y + 7.5} r="1.8" className="fill-paper" stroke="none" />
                <path d={`M${x + 7.5} ${y + 15.5} L${x + 12} ${y + 10} L${x + 15.5} ${y + 13.5} L${x + 19} ${y + 9.5} L${x + 22.5} ${y + 15.5} Z`} fill="currentColor" stroke="none" />
              </g>
            )}
          </g>
        );
      })}
      {/* 14일: 연필로 동그라미와 하트 */}
      {(() => {
        const i = 14 + lead - 1;
        const x = left + (i % 7) * cw + cw / 2;
        const y = gy + Math.floor(i / 7) * ch + ch / 2;
        return (
          <g>
            <ellipse cx={x} cy={y} rx="15" ry="13" strokeWidth="1.3" transform={`rotate(-8 ${x} ${y})`} />
            <path d={`M${x + 2} ${y + 3} c-2 -4 -8 -3 -7 1.5 c0.5 3 7 6.5 7 6.5 c0 0 6.5 -3.5 7 -6.5 c1 -4.5 -5 -5.5 -7 -1.5 Z`} fill={F(id, 'k')} strokeWidth="0.8" />
          </g>
        );
      })()}
      <rect x="44" y="70" width="212" height="264" />

      {/* ---------- 선반과 4B 연필 ---------- */}
      <rect x="14" y="352" width="272" height="10" className="fill-paper" />
      <rect x="14" y="352" width="272" height="10" fill={F(id, 'm')} />
      <rect x="14" y="362" width="272" height="14" fill={F(id, 'k')} stroke="none" />
      {[355, 358].map((y) => (
        <path key={y} d={`M18 ${y} C90 ${y - 2} 170 ${y + 2} 282 ${y - 1}`} strokeWidth="0.5" className="stroke-paper" />
      ))}
      {/* 연필 그림자 */}
      <path d="M50 352 L236 352 L240 349 L56 349 Z" fill={F(id, 'k')} stroke="none" />
      {/* 깎은 나무와 심 */}
      <path d="M72 334 L48 340 L72 346 Z" className="fill-paper" />
      {range(4).map((i) => (
        <line key={i} x1={72 - i * 5} y1={334 + i * 1.25} x2={70 - i * 5} y2={346 - i * 1.25} strokeWidth="0.5" />
      ))}
      <path d="M72 334 L48 340 L72 346 Z" />
      <path d="M48 340 L56 338 L56 342 Z" fill="currentColor" />
      {/* 육각 몸통: 면 세 개 */}
      <rect x="72" y="334" width="142" height="12" className="fill-paper" />
      <rect x="72" y="338" width="142" height="4" fill={F(id, 'm')} stroke="none" />
      <rect x="72" y="342" width="142" height="4" fill={F(id, 'k')} stroke="none" />
      <line x1="72" y1="338" x2="214" y2="338" strokeWidth="0.6" />
      <line x1="72" y1="342" x2="214" y2="342" strokeWidth="0.6" />
      <line x1="76" y1="335.6" x2="210" y2="335.6" strokeWidth="1" className="stroke-paper" />
      <rect x="72" y="334" width="142" height="12" />
      <text x="150" y="340.8" textAnchor="middle" fill="currentColor" stroke="none" style={{ font: '700 4.4px var(--font-sans), sans-serif', letterSpacing: '0.3em' }}>
        URIDURI 4B
      </text>
      {/* 쇠테와 지우개 */}
      <rect x="214" y="333" width="14" height="14" className="fill-paper" />
      {range(4).map((i) => (
        <line key={i} x1={217 + i * 3} y1="333" x2={217 + i * 3} y2="347" strokeWidth="0.7" />
      ))}
      <rect x="214" y="342" width="14" height="5" fill={F(id, 'd')} stroke="none" />
      <rect x="214" y="333" width="14" height="14" />
      <path d="M228 334 H236 Q240 334 240 340 Q240 346 236 346 H228 Z" className="fill-paper" />
      <path d="M228 341 H239 Q238 346 236 346 H228 Z" fill={F(id, 'm')} stroke="none" />
      <path d="M228 334 H236 Q240 334 240 340 Q240 346 236 346 H228 Z" />
    </Frame>
  );
}

const ARTS = [Camera, Houses, Newspaper, Calendar];

/** n: 1~4장 */
export function IntroArt({ n }: { n: number }) {
  const Art = ARTS[n - 1] ?? Camera;
  return <Art />;
}
