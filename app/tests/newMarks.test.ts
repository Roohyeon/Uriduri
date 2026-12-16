import test from 'node:test';
import assert from 'node:assert/strict';
import { newIds, parseMarks } from '../src/lib/newMarks.ts';

const x = (id: string, authorId: string, createdAt: number) => ({ id, authorId, createdAt });

test('NEW: 상대가 새로 적은 것만, 본 것과 예전 것은 빼고', () => {
  const list = [x('old', 'B', 5), x('mine', 'A', 20), x('seen', 'B', 20), x('new', 'B', 20)];
  assert.deepEqual([...newIds(list, 'A', { since: 10, seen: ['seen'] })], ['new']);
  assert.equal(newIds(list, 'A', null).size, 0);
});

test('NEW: 망가진 기록은 없는 것으로', () => {
  assert.equal(parseMarks('{oops'), null);
  assert.equal(parseMarks('{"since":1}'), null);
  assert.deepEqual(parseMarks('{"since":1,"seen":["a"]}'), { since: 1, seen: ['a'] });
});
