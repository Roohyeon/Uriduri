// 주소 ↔ 화면 (디자인 보류 C4: 주소에 화면을 반영해 새로고침·뒤로가기가 되게) — 순수 함수
export type Route =
  | { name: 'list' }
  /** 홈 — 주간 신문 (2026-11-23) */
  | { name: 'news' }
  /** 자유 꾸미기 보드 (예전 홈, 2026-11-23 / → /decor) */
  | { name: 'desk' }
  | { name: 'album' }
  /** 주간 다이어리 — 한 주 편성표 (2026-11-23) */
  | { name: 'diary' }
  /** 주간 다이어리의 하루 — 일기면 (2026-11-23, /diary/2026-11-23) */
  | { name: 'diaryDay'; date: string }
  /** 홈 대표 사진 고르기 (2026-11-23) */
  | { name: 'cover' }
  | { name: 'login' }
  | { name: 'intro' }
  | { name: 'invite'; token: string }
  | { name: 'nickname' }
  | { name: 'anniversary' }
  | { name: 'noroom' }
  | { name: 'created' }
  | { name: 'compose' }
  | { name: 'detail'; id: string }
  | { name: 'edit'; id: string }
  | { name: 'settings' }
  /** 공통 컴포넌트 미리보기 — 개발 모드에서만 열린다 (2026-11-23) */
  | { name: 'paperdemo' }
  | { name: 'notfound'; path: string };

/** Vite 개발 서버일 때만 true (node 테스트에서는 import.meta.env가 없다) */
const DEV = (import.meta as { env?: { DEV?: boolean } }).env?.DEV === true;

const ID = '([A-Za-z0-9_-]{1,64})';
const table: [RegExp, (m: RegExpExecArray) => Route][] = [
  [/^\/$/, () => ({ name: 'news' })], // 홈 = 주간 신문 (2026-11-23)
  [/^\/decor$/, () => ({ name: 'desk' })], // 자유 꾸미기 보드 (예전 홈)
  [/^\/board$/, () => ({ name: 'list' })], // 영수증 보드
  [/^\/album$/, () => ({ name: 'album' })], // 사진첩
  [/^\/diary$/, () => ({ name: 'diary' })], // 주간 다이어리 (편성표)
  [/^\/diary\/(\d{4}-\d{2}-\d{2})$/, (m) => ({ name: 'diaryDay', date: m[1] })], // 다이어리의 하루 (일기면)
  [/^\/cover$/, () => ({ name: 'cover' })], // 홈 대표 사진 고르기
  [/^\/login$/, () => ({ name: 'login' })],
  [/^\/welcome\/intro$/, () => ({ name: 'intro' })],
  [new RegExp(`^/i/${ID}$`), (m) => ({ name: 'invite', token: m[1] })],
  [/^\/welcome\/nickname$/, () => ({ name: 'nickname' })],
  [/^\/welcome\/anniversary$/, () => ({ name: 'anniversary' })],
  [/^\/room\/new$/, () => ({ name: 'noroom' })],
  [/^\/room\/created$/, () => ({ name: 'created' })],
  [/^\/new$/, () => ({ name: 'compose' })],
  [new RegExp(`^/r/${ID}$`), (m) => ({ name: 'detail', id: m[1] })],
  [new RegExp(`^/r/${ID}/edit$`), (m) => ({ name: 'edit', id: m[1] })],
  [/^\/settings$/, () => ({ name: 'settings' })],
  ...(DEV ? [[/^\/dev\/paper$/, () => ({ name: 'paperdemo' })] as [RegExp, (m: RegExpExecArray) => Route]] : []),
];

export function parseRoute(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  for (const [re, make] of table) {
    const m = re.exec(path);
    if (m) return make(m);
  }
  return { name: 'notfound', path };
}

export function routePath(r: Route): string {
  switch (r.name) {
    case 'news': return '/';
    case 'desk': return '/decor';
    case 'list': return '/board';
    case 'album': return '/album';
    case 'diary': return '/diary';
    case 'diaryDay': return `/diary/${r.date}`;
    case 'cover': return '/cover';
    case 'login': return '/login';
    case 'intro': return '/welcome/intro';
    case 'invite': return `/i/${r.token}`;
    case 'nickname': return '/welcome/nickname';
    case 'anniversary': return '/welcome/anniversary';
    case 'noroom': return '/room/new';
    case 'created': return '/room/created';
    case 'compose': return '/new';
    case 'detail': return `/r/${r.id}`;
    case 'edit': return `/r/${r.id}/edit`;
    case 'settings': return '/settings';
    case 'paperdemo': return '/dev/paper';
    case 'notfound': return r.path;
  }
}

/** 탭 제목에 쓰는 화면 이름 */
export const routeTitle: Record<Route['name'], string> = {
  list: '우리 보드',
  news: '주간 신문',
  desk: '꾸미기 보드',
  diary: '주간 다이어리',
  diaryDay: '다이어리 일기면',
  album: '사진첩',
  cover: '대표 사진 고르기',
  login: '로그인',
  intro: '앱 소개',
  invite: '초대',
  nickname: '닉네임 정하기',
  anniversary: '사귄 날',
  noroom: '우리 방',
  created: '방 만들기 완료',
  compose: '영수증 발행',
  detail: '영수증 보기',
  edit: '영수증 수정',
  settings: '설정',
  paperdemo: '컴포넌트 미리보기',
  notfound: '찾을 수 없는 화면',
};
