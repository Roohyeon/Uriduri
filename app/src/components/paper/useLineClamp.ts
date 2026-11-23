import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * 긴 글 접기/펼치기 — 줄 자르기는 CSS(-webkit-line-clamp)가 하고, 잘렸는지는 실제 높이를 재서 판단한다.
 * - 접힌 상태에서 전체 높이(scrollHeight) > 보이는 높이(clientHeight)면 넘침 → "더 보기"
 * - 폭이 바뀔 때(ResizeObserver), 글꼴을 다 받았을 때(document.fonts.ready) 다시 잰다
 * - 펼친 동안은 재지 않는다 (펼치면 두 높이가 같아져서 "안 넘침"으로 잘못 판단하므로)
 * 쓰는 법: 글 요소에 ref를 달고, open이면 줄 자르기를 푸는 클래스를 붙인다. 단추는 showToggle일 때만
 */
export function useLineClamp<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el || open) return;
    setOverflows(el.scrollHeight > el.clientHeight + 1); // +1: 소수점 높이 오차
  }, [open]);
  useLayoutEffect(measure, [measure, text]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    let alive = true;
    void document.fonts?.ready.then(() => { if (alive) measure(); });
    return () => { alive = false; ro.disconnect(); };
  }, [measure]);

  return { ref, open, toggle: () => setOpen((v) => !v), showToggle: overflows || open };
}
