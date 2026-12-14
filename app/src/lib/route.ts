// 주소 ↔ 화면 (디자인 보류 C4: 주소에 화면을 반영해 새로고침·뒤로가기가 되게) — 순수 함수
// v7 (2026-12-11): 1차는 홈 · Dear Diary(+새 기록) · 캘린더 · 설정 · 처음 들어오는 길.
// 1차에 없는 화면(찜 목록, 스티커 다이어리, 기사 글 상세·고치기)은 주소에서만 뺀다. 예전 화면 코드가 이름을 쓰므로 타입에는 남긴다.
// 2026-12-03 기획서 5장 화면 구성: 홈 · 캘린더 · 일기면 · 기사 글 상세 · 찜 목록 · 스티커 다이어리 · 설정 · 처음 화면들
export type Route =
  /** 홈 — 이번 주 1면 */
  | { name: 'news' }
  /** 한 달 캘린더 */
  | { name: 'calendar' }
  /** Dear Diary 그날 (/diary/2026-12-02). 고른 날을 주소에 남긴다 */
  | { name: 'diaryDay'; date: string }
  /** 새 기록 (/diary/2026-12-02/new) — 그날 기록이 된다. 지난 날에도 쓸 수 있다 (2026-12-14 사용자 결정) */
  | { name: 'compose'; date: string }
  /** 찜 목록 (예전 사진첩 자리) */
  | { name: 'likes' }
  /** 스티커 다이어리 */
  | { name: 'notebook' }
  | { name: 'login' }
  | { name: 'intro' }
  | { name: 'invite'; token: string }
  | { name: 'nickname' }
  | { name: 'gender' }
  | { name: 'anniversary' }
  | { name: 'noroom' }
  | { name: 'created' }
  | { name: 'detail'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'settings' }
  | { name: 'notfound'; path: string };


const ID = '([A-Za-z0-9_-]{1,64})';
const table: [RegExp, (m: RegExpExecArray) => Route][] = [
  [/^\/$/, () => ({ name: 'news' })],
  [/^\/calendar$/, () => ({ name: 'calendar' })],
  [/^\/diary\/(\d{4}-\d{2}-\d{2})$/, (m) => ({ name: 'diaryDay', date: m[1] })],
  [/^\/diary\/(\d{4}-\d{2}-\d{2})\/new$/, (m) => ({ name: 'compose', date: m[1] })],
  // 1차에 없는 화면과 없앤 화면의 예전 주소 — 즐겨찾기가 깨지지 않게 홈으로 (v7)
  [/^\/(board|decor|cover|new|likes|notebook|album)$/, () => ({ name: 'news' })],
  [new RegExp(`^/r/${ID}(/edit)?$`), () => ({ name: 'news' })],
  [/^\/login$/, () => ({ name: 'login' })],
  [/^\/welcome\/intro$/, () => ({ name: 'intro' })],
  [new RegExp(`^/i/${ID}$`), (m) => ({ name: 'invite', token: m[1] })],
  [/^\/welcome\/nickname$/, () => ({ name: 'nickname' })],
  [/^\/welcome\/gender$/, () => ({ name: 'gender' })],
  [/^\/welcome\/anniversary$/, () => ({ name: 'anniversary' })],
  [/^\/room\/new$/, () => ({ name: 'noroom' })],
  [/^\/room\/created$/, () => ({ name: 'created' })],
  [/^\/settings$/, () => ({ name: 'settings' })],
];

/** today: '/diary'만 적힌 주소를 오늘 Dear Diary로 열 때 쓴다 */
export function parseRoute(pathname: string, today?: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/diary') return today ? { name: 'diaryDay', date: today } : { name: 'news' };
  if (path === '/diary/new') return today ? { name: 'compose', date: today } : { name: 'news' };
  for (const [re, make] of table) {
    const m = re.exec(path);
    if (m) return make(m);
  }
  return { name: 'notfound', path };
}

export function routePath(r: Route): string {
  switch (r.name) {
    case 'news': return '/';
    case 'calendar': return '/calendar';
    case 'diaryDay': return `/diary/${r.date}`;
    case 'compose': return `/diary/${r.date}/new`;
    case 'likes': return '/likes';
    case 'notebook': return '/notebook';
    case 'login': return '/login';
    case 'intro': return '/welcome/intro';
    case 'invite': return `/i/${r.token}`;
    case 'nickname': return '/welcome/nickname';
    case 'gender': return '/welcome/gender';
    case 'anniversary': return '/welcome/anniversary';
    case 'noroom': return '/room/new';
    case 'created': return '/room/created';
    case 'detail': return `/r/${r.id}`;
    case 'edit': return `/r/${r.id}/edit`;
    case 'settings': return '/settings';
    case 'notfound': return r.path;
  }
}

/** 탭 제목에 쓰는 화면 이름 */
export const routeTitle: Record<Route['name'], string> = {
  news: '홈',
  calendar: '캘린더',
  diaryDay: 'Dear Diary',
  compose: '새 기록',
  likes: '찜 목록',
  notebook: '스티커 다이어리',
  login: '로그인',
  intro: '앱 소개',
  invite: '초대',
  nickname: '닉네임 정하기',
  gender: '성별 고르기',
  anniversary: '사귄 날',
  noroom: '우리 방',
  created: '방 만들기 완료',
  detail: '기사 글',
  edit: '기사 글 고치기',
  settings: '설정',
  notfound: '찾을 수 없는 화면',
};
