// 시안 design/uriduri/ui/src/components/pickers.tsx를 옮긴 것. 값은 밖에서 받는다(설정·처음 설정에서 쓴다).
import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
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

/* 년·월·일 휠 — 가운데 줄이 고른 값.
   손가락으로 위아래로 밀거나(끌기), 마우스 휠을 굴리거나, 위아래 줄을 눌러 고른다.
   키보드로는 칸에 초점을 두고 위·아래 화살표로 바꾼다.
   미래 날짜와 그 달에 없는 날(2월 31일)은 고를 수 없다 (lib/settings.ts wheelBounds) */
type Col = { label: string; min: number; max: number; unit: string };
const FADE = ['opacity-30', 'opacity-60', '', 'opacity-60', 'opacity-30'];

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
      <span aria-hidden="true" className="absolute top-[88px] right-0 left-0 h-11 rounded-card bg-paper-deep" />
      {cols.map((c, ci) => {
        const v = vals[ci];
        return (
          <WheelCol
            key={c.label}
            onStep={(d) => set(ci, v + d)}
            role="spinbutton"
            tabIndex={0}
            aria-label={c.label}
            aria-valuemin={c.min}
            aria-valuemax={c.max}
            aria-valuenow={v}
            aria-valuetext={`${v}${c.unit}`}
            onKeyDown={(e) => {
              const step = ({ ArrowUp: -1, ArrowDown: 1, PageUp: -5, PageDown: 5 } as Record<string, number>)[e.key];
              if (step) {
                e.preventDefault();
                set(ci, v + step);
              }
              if (e.key === 'Home') set(ci, c.min);
              if (e.key === 'End') set(ci, c.max);
            }}
          >
            {[-2, -1, 0, 1, 2].map((o, i) => {
              const x = v + o;
              const ok = x >= c.min && x <= c.max;
              return (
                <span
                  key={o}
                  aria-hidden="true"
                  onClick={() => ok && set(ci, x)}
                  className={`flex h-11 items-center justify-center tnum ${ok && o ? 'cursor-pointer' : ''} ${o === 0 ? 'text-title font-bold' : `text-body text-ink-soft ${FADE[i]}`}`}
                >
                  {ok ? `${x}${c.unit}` : ''}
                </span>
              );
            })}
          </WheelCol>
        );
      })}
    </div>
  );
}

/* 한 칸(년·월·일): 위아래로 끌거나 휠을 굴리면 한 줄(44px)마다 한 칸씩 바뀐다.
   위로 밀면 다음 값(아래 줄)이 가운데로 온다. 조금(6px 미만)만 움직이면 누르기로 본다 */
const ROW = 44;
function WheelCol({ onStep, children, ...rest }: { onStep: (d: number) => void; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const step = useRef(onStep);
  step.current = onStep;
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      acc += e.deltaMode === 1 ? e.deltaY * ROW : e.deltaY;
      let n = 0;
      while (Math.abs(acc) >= ROW / 2) {
        const d = acc > 0 ? 1 : -1;
        n += d;
        acc -= d * ROW;
      }
      if (n) step.current(n);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <div
      ref={ref}
      {...rest}
      onPointerDown={(e) => {
        drag.current = { y: e.clientY, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dy = d.y - e.clientY;
        if (!d.moved && Math.abs(dy) < 6) return;
        if (!d.moved) {
          // 끌기로 정해진 뒤에만 손가락을 붙잡는다 (처음부터 잡으면 줄 누르기가 안 된다)
          d.moved = true;
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
        const n = Math.trunc(dy / ROW);
        if (n !== 0) {
          step.current(n);
          d.y -= n * ROW;
        }
      }}
      onPointerUp={() => {
        suppressClick.current = !!drag.current?.moved;
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.stopPropagation();
          suppressClick.current = false;
        }
      }}
      className="relative flex touch-none flex-col rounded-card select-none"
    >
      {children}
    </div>
  );
}
