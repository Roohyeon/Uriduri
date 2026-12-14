import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routePath, type Route } from '../src/lib/route.ts';

// v7: 1차 화면만 주소가 있다
const all: Route[] = [
  { name: 'news' }, { name: 'calendar' }, { name: 'diaryDay', date: '2026-11-23' }, { name: 'compose', date: '2026-12-03' },
  { name: 'login' }, { name: 'intro' }, { name: 'invite', token: 'abc_DEF-123' }, { name: 'nickname' }, { name: 'gender' },
  { name: 'anniversary' }, { name: 'noroom' }, { name: 'created' }, { name: 'settings' },
];
test('모든 화면은 주소로 갔다가 같은 화면으로 돌아온다', () => {
  for (const r of all) assert.deepEqual(parseRoute(routePath(r)), r);
});
test('홈은 /, 1차에 없는 화면과 없앤 화면의 예전 주소는 홈으로', () => {
  assert.deepEqual(parseRoute('/'), { name: 'news' });
  for (const p of ['/decor', '/board', '/album', '/likes', '/notebook', '/r/abc', '/r/abc/edit']) assert.deepEqual(parseRoute(p), { name: 'news' }, p);
});
test('/diary만 적으면 오늘 Dear Diary, /diary/new는 오늘 새 기록', () => {
  assert.deepEqual(parseRoute('/diary', '2026-12-11'), { name: 'diaryDay', date: '2026-12-11' });
  assert.deepEqual(parseRoute('/diary/new', '2026-12-11'), { name: 'compose', date: '2026-12-11' });
  assert.deepEqual(parseRoute('/diary/2026-12-03/new'), { name: 'compose', date: '2026-12-03' });
});
test('일기면 주소는 날짜 모양만', () => {
  assert.deepEqual(parseRoute('/diary/2026-11-23'), { name: 'diaryDay', date: '2026-11-23' });
  assert.equal(parseRoute('/diary/today').name, 'notfound');
});
test('끝의 / 는 무시', () => assert.deepEqual(parseRoute('/settings/'), { name: 'settings' }));
test('모르는 주소', () => assert.equal(parseRoute('/r/../../etc').name, 'notfound'));
