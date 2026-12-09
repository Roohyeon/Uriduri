// 상대가 한 일 알아내기 (2026-12-09 사용자 요청) — 순수 함수. 테스트: tests/live.test.ts
// 로컬 모드에서는 같은 브라우저의 다른 창이 저장소를 바꾸면(storage 이벤트) 바뀌기 전·후를 비교한다.
// 서버를 붙이면 실시간 구독에서 받은 바뀐 기사 글로 같은 함수를 쓴다.

type Rec = {
  id: string;
  memo: string;
  replies: { userId: string; text: string }[];
  picks: { userId: string }[];
};

/** 바뀌기 전·후 기사 글을 비교해, 상대가 새로 남긴 답글과 새로 누른 대표 지정을 알림 문구로 */
export function partnerActivity(before: Record<string, Rec>, after: Record<string, Rec>, partner: string, partnerName: string, iGa: (n: string) => string): string[] {
  const out: string[] = [];
  for (const r of Object.values(after)) {
    const prev = before[r.id];
    const had = (list: { userId: string }[] | undefined) => !!list?.some((x) => x.userId === partner);
    if (r.replies.some((x) => x.userId === partner) && !had(prev?.replies)) out.push(`${iGa(partnerName)} 답글을 남겼어요: ‘${r.memo}’`);
    if (r.picks.some((x) => x.userId === partner) && !had(prev?.picks)) out.push(`${iGa(partnerName)} 대표로 골랐어요: ‘${r.memo}’`);
  }
  return out;
}
