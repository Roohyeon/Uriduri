import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  answer,
  clampDay,
  datelineEn,
  dayCellLabel,
  dayThread,
  dropEntry,
  isValidReply,
  isValidTitle,
  mondayOf,
  propose,
  weekDays,
  type FrontState,
} from '../src/lib/diary.ts';

test('주는 월요일에 시작한다', () => {
  assert.equal(mondayOf('2026-12-10'), '2026-12-07'); // 목
  assert.equal(mondayOf('2026-12-07'), '2026-12-07'); // 월
  assert.equal(mondayOf('2026-12-13'), '2026-12-07'); // 일은 그 주 끝
  assert.equal(mondayOf('2027-01-01'), '2026-12-28'); // 해를 넘는 주
});
test('한 주 7일', () => {
  const w = weekDays('2026-11-30');
  assert.equal(w.length, 7);
  assert.equal(w[0], '2026-11-30');
  assert.equal(w[6], '2026-12-06');
});
test('주 줄 칸 이름과 날짜줄', () => {
  assert.equal(dayCellLabel('2026-12-07', true), 'MON7, 월요일 12월 7일, 기록 있음');
  assert.equal(dayCellLabel('2026-12-13', false), 'SUN13, 일요일 12월 13일');
  assert.equal(datelineEn('2026-12-02'), 'WEDNESDAY, DECEMBER 2, 2026');
});
test('주소의 날짜: 틀리거나 오늘 뒤면 오늘', () => {
  assert.equal(clampDay('2026-12-01', '2026-12-10'), '2026-12-01');
  assert.equal(clampDay('2026-12-11', '2026-12-10'), '2026-12-10');
  assert.equal(clampDay('2026-02-30', '2026-12-10'), '2026-12-10');
  assert.equal(clampDay(undefined, '2026-12-10'), '2026-12-10');
});

test('그날 대화는 기록과 답글을 시간 순서로, 다른 날 기록의 답글은 빼고', () => {
  const entries = [
    { id: 'b', createdAt: 300 },
    { id: 'a', createdAt: 100 },
  ];
  const replies = [
    { id: 'r2', entryId: 'b', at: 400 },
    { id: 'r1', entryId: 'a', at: 200 },
    { id: 'rx', entryId: 'other-day', at: 150 },
    { id: 'r0', entryId: 'a', at: 100 },
  ];
  const order = dayThread(entries, replies).map((t) => (t.kind === 'entry' ? t.entry.id : t.reply.id));
  assert.deepEqual(order, ['a', 'r0', 'r1', 'b', 'r2']);
});

test('답글: 한 줄, 100자까지, 공백만은 안 됨', () => {
  assert.ok(isValidReply('좋다'));
  assert.ok(isValidReply('가'.repeat(100)));
  assert.ok(!isValidReply('가'.repeat(101)));
  assert.ok(!isValidReply('   '));
  assert.ok(!isValidReply('두\n줄'));
});
test('제목: 필수, 임시 50자', () => {
  assert.ok(isValidTitle('붕어빵'));
  assert.ok(!isValidTitle(' '));
  assert.ok(!isValidTitle('가'.repeat(51)));
});

const W = '2026-12-07';
const empty: FrontState = { proposals: [], fronts: [] };
const ok = (s: FrontState | string): FrontState => {
  assert.equal(typeof s, 'object', `오류: ${s}`);
  return s as FrontState;
};

test('1면: 누가 제안하든 다른 한 사람이 좋아요 하면 그 주 1면이 되고 제안은 사라진다', () => {
  const s1 = ok(propose(empty, 'e1', 'A', W, 1));
  assert.equal(s1.proposals.length, 1);
  assert.equal(answer(s1, 'e1', 'A', true, 2), 'own_proposal'); // 제안한 사람은 답하지 못함
  const s2 = ok(answer(s1, 'e1', 'B', true, 2));
  assert.deepEqual(s2.proposals, []);
  assert.deepEqual(s2.fronts, [{ week: W, entryId: 'e1', at: 2 }]);
});
test('1면: 아니요면 제안만 사라진다', () => {
  const s = ok(answer(ok(propose(empty, 'e1', 'A', W, 1)), 'e1', 'B', false, 2));
  assert.deepEqual(s, empty);
});
test('1면은 한 주에 하나, 새로 동의하면 바뀐다', () => {
  let s = ok(answer(ok(propose(empty, 'e1', 'A', W, 1)), 'e1', 'B', true, 2));
  s = ok(answer(ok(propose(s, 'e2', 'B', W, 3)), 'e2', 'A', true, 4));
  assert.deepEqual(s.fronts, [{ week: W, entryId: 'e2', at: 4 }]);
  // 다른 주 1면은 그대로
  s = ok(answer(ok(propose(s, 'e3', 'A', '2026-11-30', 5)), 'e3', 'B', true, 6));
  assert.equal(s.fronts.length, 2);
});
test('1면: 이미 1면이거나 제안이 걸린 기록은 다시 제안하지 않는다', () => {
  const s = ok(propose(empty, 'e1', 'A', W, 1));
  assert.equal(propose(s, 'e1', 'B', W, 2), 'already_proposed');
  const f = ok(answer(s, 'e1', 'B', true, 3));
  assert.equal(propose(f, 'e1', 'A', W, 4), 'already_front');
});
test('기록을 지우면 제안과 1면도 같이 없어진다', () => {
  let s = ok(answer(ok(propose(empty, 'e1', 'A', W, 1)), 'e1', 'B', true, 2));
  s = ok(propose(s, 'e2', 'A', W, 3));
  assert.deepEqual(dropEntry(s, 'e1'), { proposals: s.proposals, fronts: [] });
  assert.deepEqual(dropEntry(s, 'e2').proposals, []);
});
