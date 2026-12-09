import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partnerActivity } from '../src/lib/live.ts';

const iGa = (n: string) => `${n}가`;
const rec = (id: string, replies: string[] = [], picks: string[] = []) => ({
  id, memo: `글${id}`, replies: replies.map((userId) => ({ userId, text: 'hi' })), picks: picks.map((userId) => ({ userId })),
});

test('상대가 새로 남긴 답글·대표 지정만 알린다', () => {
  const before = { a: rec('a'), b: rec('b', ['B'], ['B']) };
  const after = { a: rec('a', ['B'], ['B']), b: rec('b', ['B'], ['B', 'A']), c: rec('c', [], ['A']) };
  assert.deepEqual(partnerActivity(before, after, 'B', '두리', iGa), ['두리가 답글을 남겼어요: ‘글a’', '두리가 대표로 골랐어요: ‘글a’']);
});

test('바뀐 것이 없으면 알리지 않는다', () => {
  const s = { a: rec('a', ['B'], ['B']) };
  assert.deepEqual(partnerActivity(s, s, 'B', '두리', iGa), []);
});
