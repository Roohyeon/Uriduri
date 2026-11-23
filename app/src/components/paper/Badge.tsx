import type { ReactNode } from 'react';

/** 배지: pink 바탕 + pink-text-on-pink 글자(예: D+일수), 또는 ink 테두리만 */
export function Badge({ tone = 'pink', children }: { tone?: 'pink' | 'outline'; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}
