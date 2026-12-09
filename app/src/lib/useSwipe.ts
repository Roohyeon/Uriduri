import { useEffect, useRef, type RefObject } from 'react';

/*
 * 화면 넘기기용 가로 밀기 (2026-11-23) — 홈 ← 밀기 → 다이어리, 다이어리 왼쪽 끝·머리말에서 → 밀기 → 홈
 * - 손가락: touchstart / touchend (브라우저가 가로 스크롤을 가져가도 끝 위치를 받을 수 있게)
 * - 마우스: 누른 채 끌기 (pointerType === 'mouse'만)
 * - 60px 넘게, 세로보다 1.5배 넘게 가로로 움직였을 때만. 입력칸·창(dialog)에서 시작한 밀기는 무시
 * - from: 이 자리에서 시작한 밀기만 받는다. lock: 받은 밀기 동안 화면이 같이 스크롤되지 않게 막는다
 * - 마우스로 끌어 넘긴 직후의 클릭은 막는다 (끌다가 놓은 자리의 버튼이 눌리지 않게)
 * - 가장자리 밀기 (2026-12-03): 화면 왼쪽·오른쪽 끝 EDGE px 안에서 시작한 밀기는 onEdgeLeft/onEdgeRight로 (하단 메뉴 넘기기).
 *   그 자리에 가장자리 처리가 없으면 보통 onLeft/onRight로
 */
const MIN_X = 40; // 60px이면 짧게 민 것이 안 넘어갔다 (2026-12-09)
const EDGE = 36;

const ignored = (t: EventTarget | null) =>
  t instanceof Element && !!t.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [data-no-swipe]');

type Opts = {
  onLeft?: () => void;
  onRight?: () => void;
  /** 오른쪽 끝에서 시작해 왼쪽으로 민 것 */
  onEdgeLeft?: () => void;
  /** 왼쪽 끝에서 시작해 오른쪽으로 민 것 */
  onEdgeRight?: () => void;
  /** 이 자리(화면 좌표)에서 시작한 밀기만. 없으면 어디서든 */
  from?: (target: Element, x: number, y: number) => boolean;
  /** 받은 밀기 동안 화면 스크롤을 막는다 (세로 스크롤이 있는 화면에서는 끈다) */
  lock?: boolean;
};

export function useSwipe(ref: RefObject<HTMLElement | null>, opts: Opts) {
  const cb = useRef(opts);
  cb.current = opts;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; locked: boolean; edge: 'left' | 'right' | null } | null = null;
    let last: { x: number; y: number } | null = null; // 브라우저가 터치를 중간에 가져가도(touchcancel) 마지막 자리로 판단

    const begin = (t: EventTarget | null, x: number, y: number) => {
      if (ignored(t)) return null;
      const from = cb.current.from;
      if (from && !(t instanceof Element && from(t, x, y))) return null;
      const r = el.getBoundingClientRect();
      const edge: 'left' | 'right' | null = x - r.left < EDGE ? 'left' : r.right - x < EDGE ? 'right' : null;
      return { x, y, locked: !!cb.current.lock, edge };
    };
    const finish = (x: number, y: number) => {
      if (!start) return false;
      const dx = x - start.x, dy = y - start.y;
      const edge = start.edge;
      start = null;
      if (Math.abs(dx) < MIN_X || Math.abs(dx) < Math.abs(dy) * 1.2) return false; // 조금 비스듬해도 넘긴다 (예전 1.5배)
      const o = cb.current;
      const fn = dx < 0
        ? (edge === 'right' && o.onEdgeLeft) || o.onLeft
        : (edge === 'left' && o.onEdgeRight) || o.onRight;
      if (!fn) return false;
      fn();
      return true;
    };

    const tStart = (e: TouchEvent) => {
      start = e.touches.length === 1 ? begin(e.target, e.touches[0].clientX, e.touches[0].clientY) : null;
      last = null;
    };
    // 시작 자리를 정한 밀기: 그 사이 날짜 장이 같이 넘어가지 않게
    const tMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) last = { x: t.clientX, y: t.clientY };
      if (start?.locked && e.cancelable) e.preventDefault();
    };
    const tEnd = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      if (t) finish(t.clientX, t.clientY);
    };
    const tCancel = () => { if (last) finish(last.x, last.y); start = null; last = null; };

    const pDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      start = begin(e.target, e.clientX, e.clientY);
      if (start?.locked) e.preventDefault(); // 글자 고르기 대신 밀기
    };
    const pUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (finish(e.clientX, e.clientY)) {
        const block = (c: MouseEvent) => { c.preventDefault(); c.stopPropagation(); };
        window.addEventListener('click', block, { capture: true, once: true });
        window.setTimeout(() => window.removeEventListener('click', block, true), 0);
      }
    };

    // capture: 안쪽(날짜 장의 마우스 끌기)보다 먼저 시작 자리를 본다
    el.addEventListener('touchstart', tStart, { passive: true, capture: true });
    el.addEventListener('touchmove', tMove, { passive: false });
    el.addEventListener('touchend', tEnd, { passive: true });
    el.addEventListener('touchcancel', tCancel, { passive: true });
    el.addEventListener('pointerdown', pDown, true);
    window.addEventListener('pointerup', pUp);
    return () => {
      el.removeEventListener('touchstart', tStart, true);
      el.removeEventListener('touchmove', tMove);
      el.removeEventListener('touchend', tEnd);
      el.removeEventListener('touchcancel', tCancel);
      el.removeEventListener('pointerdown', pDown, true);
      window.removeEventListener('pointerup', pUp);
    };
  }, [ref]);
}
