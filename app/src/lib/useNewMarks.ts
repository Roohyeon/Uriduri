// NEW 표시를 붙일 번호들. 보고 있는 동안은 붙어 있고, 화면·달·날을 옮기거나 앱을 나갔다 오면 사라진다.
import { useEffect, useMemo, useState } from 'react';
import { newIds, parseMarks, type Marks } from './newMarks';

const key = (me: string) => `uriduri.new.${me}`;
const read = (me: string): Marks | null => {
  try {
    return parseMarks(localStorage.getItem(key(me)));
  } catch {
    return null;
  }
};
const write = (me: string, m: Marks) => {
  try {
    localStorage.setItem(key(me), JSON.stringify(m));
  } catch {
    /* 못 남기면 다음에도 NEW로 보일 뿐 */
  }
};

/** 이 휴대폰에서 이 사람이 처음 쓰는 때를 적어 둔다 (그 전 것까지 모두 NEW가 되지 않게) */
export function startMarks(me: string): void {
  if (!read(me)) write(me, { since: Date.now(), seen: [] });
}

/** shown: 지금 화면에 보이는 것. page: 보고 있는 달이나 날 */
export function useNewMarks(me: string, page: string, shown: { id: string; authorId: string; createdAt: number }[]): Set<string> {
  const [back, setBack] = useState(0); // 앱으로 돌아온 횟수
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setBack((n) => n + 1);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  // 이 화면을 열 때의 기록으로 판단한다 (보는 동안 '봤음'으로 적어도 표시는 남는다)
  const before = useMemo(() => read(me), [me, page, back]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => newIds(shown, me, before), [shown, me, before]);
  useEffect(() => {
    if (!ids.size || document.visibilityState !== 'visible') return; // 뒤에 있는 동안 온 것은 아직 본 것이 아니다
    const now = read(me);
    if (now) write(me, { ...now, seen: [...new Set([...now.seen, ...ids])] });
  }, [ids, me, back]);
  return ids;
}
