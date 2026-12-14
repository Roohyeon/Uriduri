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
      {one('l', 5, 0.45)}
      {one('m', 3.4, 0.55)}
      {one('d', 2.4, 0.7)}
      {cross('x', 3.4, 0.5)}
      {cross('k', 2.2, 0.65)}
      <pattern id={`${id}-h`} width="4" height="3" patternUnits="userSpaceOnUse">
        <line x1="0" y1="1.5" x2="4" y2="1.5" stroke="currentColor" strokeWidth="0.5" />
      </pattern>
      {/* 연필 느낌 (2026-12-14 사용자 요청: 딱딱하지 않게):
          1) 낮은 주파수 노이즈로 선을 살짝 흔들어 손으로 그은 듯하게
          2) 높은 주파수 노이즈로 종이 결처럼 군데군데 옅게 (흑연 가루 느낌) */}
      <filter id={`${id}-pencil`} x="-3%" y="-3%" width="106%" height="106%">
        <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="4" result="warp" />
        <feDisplacementMap in="SourceGraphic" in2="warp" scale="3" xChannelSelector="R" yChannelSelector="G" result="wob" />
        <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="9" result="grain" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -1.3 0 0 0 1.5" result="tooth" />
        <feComposite in="wob" in2="tooth" operator="in" />
      </filter>
    </defs>
  );
}

function Frame({ id, children }: { id: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 300 400" className="h-full w-full" style={{ color: '#46423d' }} fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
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

/** 2. 서로의 하루에 답해요: 마주 본 두 집 창문 사이를 오가는 편지와 하트 */
function Houses() {
  const id = 'ia2';
  /** side: 'r'면 오른쪽 옆면(그늘), 'l'이면 왼쪽 옆면(밝음) */
  const house = (x: number, side: 'l' | 'r') => {
    const w = 96;
    const dx = side === 'r' ? 14 : -14;
    const ex = side === 'r' ? x + w : x;
    const win = range(3).flatMap((r) => range(2).map((c) => ({ x: x + 16 + c * 40, y: 192 + r * 50 })));
    const lit = win[side === 'r' ? 1 : 0];
    return (
      <g>
        {/* 옆면: 지붕 옆 경사면 → 벽 옆면 */}
        <path d={`M${ex} 172 L${ex + dx} 162 L${x + w / 2 + dx} 102 L${x + w / 2} 112 Z`} className="fill-paper" />
        <path d={`M${ex} 172 L${ex + dx} 162 L${x + w / 2 + dx} 102 L${x + w / 2} 112 Z`} fill={F(id, side === 'r' ? 'k' : 'd')} />
        <path d={`M${ex} 172 L${ex + dx} 162 L${ex + dx} 322 L${ex} 332 Z`} className="fill-paper" />
        <path d={`M${ex} 172 L${ex + dx} 162 L${ex + dx} 322 L${ex} 332 Z`} fill={F(id, side === 'r' ? 'k' : 'm')} />
        {/* 지붕: 왼쪽 반은 밝게, 오른쪽 반은 그늘 */}
        <path d={`M${x} 172 L${x + w / 2} 112 L${x + w / 2} 172 Z`} className="fill-paper" />
        <path d={`M${x} 172 L${x + w / 2} 112 L${x + w / 2} 172 Z`} fill={F(id, 'l')} />
        <path d={`M${x + w / 2} 112 L${x + w} 172 L${x + w / 2} 172 Z`} fill={F(id, 'x')} />
        <path d={`M${x} 172 L${x + w / 2} 112 L${x + w} 172`} />
        {/* 지붕창 */}
        <rect x={x + w / 2 - 9} y="130" width="18" height="24" className="fill-paper" />
        <rect x={x + w / 2 - 6} y="134" width="12" height="16" fill={F(id, 'd')} />
        {/* 벽: 옅은 빗금 + 오른쪽 끝 그늘 */}
        <rect x={x} y="172" width={w} height="160" className="fill-paper" />
        <rect x={x} y="172" width={w} height="160" fill={F(id, 'l')} />
        <rect x={x + w - 14} y="173" width="13" height="158" fill={F(id, 'm')} stroke="none" />
        {/* 처마 그림자 */}
        <rect x={x} y="173" width={w} height="6" fill={F(id, 'd')} stroke="none" />
        <line x1={x - 4} y1="172" x2={x + w + 4} y2="172" strokeWidth="1.8" />
        {win.map((p, i) => (
          <g key={i}>
            <rect x={p.x} y={p.y} width="24" height="34" className="fill-paper" />
            {p !== lit && <rect x={p.x} y={p.y} width="24" height="34" fill={F(id, 'x')} stroke="none" />}
            {/* 창 안쪽 위·왼쪽 그늘 (움푹 들어간 느낌) */}
            <path d={`M${p.x} ${p.y} H${p.x + 24} V${p.y + 4} H${p.x + 4} V${p.y + 34} H${p.x} Z`} fill={F(id, 'k')} stroke="none" />
            <rect x={p.x} y={p.y} width="24" height="34" />
            <line x1={p.x + 12} y1={p.y + 4} x2={p.x + 12} y2={p.y + 34} strokeWidth="0.8" />
            <line x1={p.x + 4} y1={p.y + 18} x2={p.x + 24} y2={p.y + 18} strokeWidth="0.8" />
            {/* 창턱과 그 아래 그림자 */}
            <line x1={p.x - 3} y1={p.y + 36} x2={p.x + 27} y2={p.y + 36} strokeWidth="1.6" />
            <rect x={p.x - 2} y={p.y + 37} width="28" height="3" fill={F(id, 'd')} stroke="none" />
          </g>
        ))}
        {/* 문 */}
        <rect x={x + w / 2 - 10} y="300" width="20" height="32" className="fill-paper" />
        <rect x={x + w / 2 - 10} y="300" width="20" height="32" fill={F(id, 'k')} />
      </g>
    );
  };
  return (
    <Frame id={id}>
      {/* 땅에 드리운 그림자 (오른쪽으로) */}
      <path d="M18 332 L128 332 L150 344 L40 344 Z" fill={F(id, 'k')} stroke="none" />
      <path d="M172 332 L282 332 L290 344 L192 344 Z" fill={F(id, 'k')} stroke="none" />
      {house(18, 'r')}
      {house(186, 'l')}
      {/* 두 창문 사이 오가는 길 */}
      <path d="M106 210 C132 150 168 150 194 210" strokeDasharray="3 5" strokeWidth="1" />
      {/* 편지: 그림자 → 봉투 */}
      <g transform="rotate(-12 150 150)">
        <rect x="137" y="144" width="32" height="22" fill={F(id, 'd')} stroke="none" />
        <rect x="134" y="140" width="32" height="22" className="fill-paper" />
        <rect x="134" y="140" width="32" height="22" />
        <path d="M134 140 L150 154 L166 140" />
        <path d="M134 162 L146 151 M166 162 L154 151" strokeWidth="0.8" />
      </g>
      {/* 하트: 오른쪽 아래는 진하게, 왼쪽 위에 흰 점 */}
      <path d="M150 106 c-4 -8 -16 -6 -14 3 c1 6 14 13 14 13 c0 0 13 -7 14 -13 c2 -9 -10 -11 -14 -3 Z" className="fill-paper" />
      <path d="M150 106 c-4 -8 -16 -6 -14 3 c1 6 14 13 14 13 c0 0 13 -7 14 -13 c2 -9 -10 -11 -14 -3 Z" fill={F(id, 'k')} />
      <circle cx="142" cy="104" r="2" className="fill-paper" stroke="none" />
      <Ground id={id} y={344} />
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
