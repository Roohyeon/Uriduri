import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enDate, newestFirst, resolveCover } from '../src/lib/cover.ts';

const it = (id: string, date: string, createdAt = 0) => ({ id, date, createdAt });

test('최신순: 최근 날짜 → 같은 날이면 늦게 쓴 것', () => {
  const list = [it('a', '2026-11-20', 9), it('b', '2026-11-24', 1), it('c', '2026-11-24', 5)];
  assert.deepEqual(newestFirst(list).map((x) => x.id), ['c', 'b', 'a']);
});

test('대표: 고른 기록 → 없으면 가장 최근 → 기록이 없으면 없음', () => {
  const list = [it('a', '2026-11-20'), it('b', '2026-11-24')];
  assert.equal(resolveCover(list, 'a')?.id, 'a');
  assert.equal(resolveCover(list, null)?.id, 'b');
  assert.equal(resolveCover(list, 'deleted')?.id, 'b');
  assert.equal(resolveCover([], 'a'), undefined);
});

test('영어 날짜는 그 날짜 그대로', () => {
  assert.equal(enDate('2026-11-24'), 'Tue, Nov 24');
  assert.equal(enDate('2027-01-01'), 'Fri, Jan 1');
});
