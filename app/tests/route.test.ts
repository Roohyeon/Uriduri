import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routePath, type Route } from '../src/lib/route.ts';

const all: Route[] = [
  { name: 'news' }, { name: 'calendar' }, { name: 'diaryDay', date: '2026-11-23' }, { name: 'likes' }, { name: 'notebook' },
  { name: 'login' }, { name: 'intro' }, { name: 'invite', token: 'abc_DEF-123' }, { name: 'nickname' }, { name: 'gender' },
  { name: 'anniversary' }, { name: 'noroom' }, { name: 'created' },
  { name: 'detail', id: 'r1' }, { name: 'edit', id: 'r1' }, { name: 'settings' },
];
test('모든 화면은 주소로 갔다가 같은 화면으로 돌아온다', () => {
  for (const r of all) assert.deepEqual(parseRoute(routePath(r)), r);
});
test('홈은 이번 주 1면, 없앤 화면의 예전 주소는 가까운 화면으로', () => {
  assert.deepEqual(parseRoute('/'), { name: 'news' });
  assert.deepEqual(parseRoute('/decor'), { name: 'news' });
  assert.deepEqual(parseRoute('/board'), { name: 'news' });
  assert.deepEqual(parseRoute('/diary'), { name: 'calendar' });
  assert.deepEqual(parseRoute('/album'), { name: 'likes' });
});
test('일기면 주소는 날짜 모양만', () => {
  assert.deepEqual(parseRoute('/diary/2026-11-23'), { name: 'diaryDay', date: '2026-11-23' });
  assert.equal(parseRoute('/diary/today').name, 'notfound');
});
test('끝의 / 는 무시', () => assert.deepEqual(parseRoute('/settings/'), { name: 'settings' }));
test('모르는 주소', () => assert.equal(parseRoute('/r/../../etc').name, 'notfound'));
