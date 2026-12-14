// 시안 design/uriduri/ui/src/components/pickers.tsx를 옮긴 것. 값은 밖에서 받는다(설정·처음 설정에서 쓴다).
import { useLayoutEffect, useRef, useState } from 'react';
import { todayIso, type IsoDate } from '../../lib/dates';
import { clampYmd, wheelBounds, WHEEL_MIN_YEAR, type Ymd } from '../../lib/settings';
import type { Gender } from '../../services';

export function GenderPicker({ value, onChange }: { value: Gender; onChange: (g: Gender) => void }) {
  const opt = (id: Gender, label: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === id}
      onClick={() => onChange(id)}
      className={`flex h-12 flex-1 cursor-pointer items-center justify-center rounded-full text-body font-semibold ${value === id ? 'bg-ink text-paper' : 'border border-ink-soft/80 bg-paper-fill'}`}
    >
      {label}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="성별" className="flex gap-2">
      {opt('female', '여자')}
      {opt('male', '남자')}
    </div>
  );
}

/* 년·월·일 휠 — 룰렛처럼 돈다 (2026-12-14 사용자 요청).
   손가락으로 튕기면 관성으로 돌다가 한 줄에 딱 멈춘다(스크롤 스냅). 가운데서 멀수록 기울고 흐려져 원통처럼 보인다.
   마우스로는 휠을 굴리거나 끌고, 줄을 눌러도 그 값으로 돈다. 키보드는 칸에 초점을 두고 위·아래 화살표.
   미래 날짜와 그 달에 없는 날(2월 31일)은 목록에 없다 (lib/settings.ts wheelBounds) */
type Col = { label: string; min: number; max: number; unit: string };

export function DateWheel({ initial = [2025, 10, 25], today = todayIso(), onChange }: { initial?: Ymd; today?: IsoDate; onChange?: (v: Ymd) => void }) {
  const [minYear] = useState(() => Math.min(WHEEL_MIN_YEAR, initial[0]));
  const [vals, setVals] = useState<Ymd>(() => clampYmd(initial, today, minYear));
  const b = wheelBounds(vals, today, minYear);
  const cols: Col[] = [
    { label: '년', min: b.year[0], max: b.year[1], unit: '년' },
    { label: '월', min: b.month[0], max: b.month[1], unit: '월' },
    { label: '일', min: b.day[0], max: b.day[1], unit: '일' },
  ];
  const set = (ci: number, v: number) => {
    const next = clampYmd(vals.map((x, i) => (i === ci ? v : x)) as Ymd, today, minYear);
    setVals(next);
    onChange?.(next);
  };
  return (
    <div role="group" aria-label="사귄 날" className="relative grid grid-cols-[1.4fr_1fr_1fr] gap-2">
      <span aria-hidden="true" className="pointer-events-none absolute top-[88px] right-0 left-0 h-11 rounded-card bg-paper-deep" />
      {cols.map((c, ci) => (
        <WheelCol key={c.label} col={c} value={vals[ci]} onPick={(v) => set(ci, v)} />
      ))}
    </div>
  );
}

const ROW = 44; // 한 줄 높이(px). 보이는 줄은 5개 → 220px, 가운데 줄 위로 88px
const VISIBLE = 5;

function WheelCol({ col, value, onPick }: { col: Col; value: number; onPick: (v: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const busy = useRef(false); // 사람이 돌리는 중이면 밖에서 값이 바뀌어도 위치를 맞추지 않는다
  const settle = useRef<number | undefined>(undefined);
  const drag = useRef<{ y: number; top: number } | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const items = Array.from({ length: col.max - col.min + 1 }, (_, i) => col.min + i);

  // 가운데서 떨어진 만큼 기울이고 흐리게 (원통 모양)
  const paint = () => {
    const el = box.current;
    if (!el) return;
    const center = el.scrollTop / ROW;
    el.querySelectorAll<HTMLElement>('[data-i]').forEach((it) => {
      const d = Number(it.dataset.i) - center;
      const a = Math.min(Math.abs(d), 3);
      it.style.transform = `rotateX(${(-d * 22).toFixed(1)}deg) scale(${(1 - a * 0.06).toFixed(3)})`;
      it.style.opacity = String(Math.max(0.15, 1 - a * 0.32));
      it.dataset.on = Math.abs(d) < 0.5 ? '1' : '0';
    });
  };

  // 값(또는 고를 수 있는 범위)이 바뀌면 그 줄로 맞춘다
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || busy.current) return;
    el.scrollTop = (value - col.min) * ROW;
    paint();
  });

  const commit = () => {
    const el = box.current;
    if (!el) return;
    busy.current = false;
    const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ROW)));
    if (col.min + i !== value) pick.current(col.min + i);
    else {
      el.scrollTop = i * ROW;
      paint();
    }
  };

  const goTo = (v: number, smooth = true) => {
    const el = box.current;
    if (!el) return;
    busy.current = true;
    el.scrollTo({ top: (v - col.min) * ROW, behavior: smooth ? 'smooth' : 'auto' });
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(commit, smooth ? 350 : 0);
  };

  return (
    <div
      role="spinbutton"
      tabIndex={0}
      aria-label={col.label}
      aria-valuemin={col.min}
      aria-valuemax={col.max}
      aria-valuenow={value}
      aria-valuetext={`${value}${col.unit}`}
      onKeyDown={(e) => {
        const step = ({ ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 } as Record<string, number>)[e.key];
        let next: number | undefined;
        if (step) next = value + step;
        if (e.key === 'Home') next = col.min;
        if (e.key === 'End') next = col.max;
        if (next === undefined) return;
        e.preventDefault();
        goTo(Math.max(col.min, Math.min(col.max, next)));
      }}
      className="relative rounded-card"
    >
      <div
        ref={box}
        aria-hidden="true"
        onScroll={() => {
          paint();
          busy.current = true;
          window.clearTimeout(settle.current);
          settle.current = window.setTimeout(commit, 140); // 멈추고 잠깐 뒤에 값으로 정한다
        }}
        onPointerDown={(e) => {
          // 마우스는 끌어서도 돌린다 (손가락은 기기 스크롤이 관성까지 해 준다)
          if (e.pointerType !== 'mouse' || !box.current) return;
          drag.current = { y: e.clientY, top: box.current.scrollTop };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !box.current) return;
          if (Math.abs(e.clientY - d.y) > 4) e.currentTarget.setPointerCapture?.(e.pointerId);
          box.current.style.scrollSnapType = 'none';
          box.current.scrollTop = d.top - (e.clientY - d.y);
        }}
        onPointerUp={() => {
          if (!drag.current || !box.current) return;
          drag.current = null;
          box.current.style.scrollSnapType = '';
          goTo(col.min + Math.round(box.current.scrollTop / ROW));
        }}
        className="snap-y snap-mandatory overflow-y-scroll overscroll-contain select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ height: ROW * VISIBLE, paddingBlock: ROW * 2, perspective: 600 }}
      >
        {items.map((x, i) => (
          <span
            key={x}
            data-i={i}
            onClick={() => goTo(x)}
            className="flex h-11 cursor-pointer snap-center items-center justify-center text-body text-ink-soft tnum will-change-transform data-[on=1]:text-title data-[on=1]:font-bold data-[on=1]:text-ink"
          >
            {x}
            {col.unit}
          </span>
        ))}
      </div>
    </div>
  );
}
