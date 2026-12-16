// NEW 표시 (2026-12-16 대표 결정, prd 6-3-2): 상대가 새로 적은 것에만, 한 번 보고 나가면 사라진다.
// 이 휴대폰에서 본 것의 번호(id)만 기기에 남긴다. 처음 쓰는 때(since)보다 먼저 적힌 것은 새것으로 치지 않는다.
export type Marks = { since: number; seen: string[] };

export function parseMarks(raw: string | null): Marks | null {
  try {
    const m = JSON.parse(raw ?? 'null') as Marks | null;
    return m && typeof m.since === 'number' && Array.isArray(m.seen) ? m : null;
  } catch {
    return null;
  }
}

/** 상대가 적었고, 처음 쓴 때 뒤에 생겼고, 아직 본 적 없는 것 */
export function newIds(items: { id: string; authorId: string; createdAt: number }[], me: string, marks: Marks | null): Set<string> {
  if (!marks) return new Set();
  const seen = new Set(marks.seen);
  return new Set(items.filter((x) => x.authorId !== me && x.createdAt > marks.since && !seen.has(x.id)).map((x) => x.id));
}
