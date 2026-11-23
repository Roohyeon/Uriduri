import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routePath, type Route } from '../src/lib/route.ts';

const all: Route[] = [
  { name: 'list' }, { name: 'news' }, { name: 'desk' }, { name: 'album' }, { name: 'diary' }, { name: 'diaryDay', date: '2026-11-23' }, { name: 'cover' }, { name: 'login' }, { name: 'intro' }, { name: 'invite', token: 'abc_DEF-123' }, { name: 'nickname' },
  { name: 'anniversary' }, { name: 'noroom' }, { name: 'created' }, { name: 'compose' },
  { name: 'detail', id: 'r1' }, { name: 'edit', id: 'r1' }, { name: 'settings' },
];
test('모든 화면은 주소로 갔다가 같은 화면으로 돌아온다', () => {
  for (const r of all) assert.deepEqual(parseRoute(routePath(r)), r);
});
test('홈은 주간 신문, 꾸미기 보드는 /decor', () => {
  assert.deepEqual(parseRoute('/'), { name: 'news' });
  assert.deepEqual(parseRoute('/decor'), { name: 'desk' });
  assert.deepEqual(parseRoute('/cover'), { name: 'cover' });
});
test('다이어리 하루 주소는 날짜 모양만', () => {
  assert.deepEqual(parseRoute('/diary/2026-11-23'), { name: 'diaryDay', date: '2026-11-23' });
  assert.equal(parseRoute('/diary/today').name, 'notfound');
});
test('끝의 / 는 무시', () => assert.deepEqual(parseRoute('/settings/'), { name: 'settings' }));
test('모르는 주소', () => assert.equal(parseRoute('/r/../../etc').name, 'notfound'));
