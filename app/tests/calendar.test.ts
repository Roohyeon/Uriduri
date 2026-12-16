import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths,
  dayCellName,
  entriesByDay,
  monthBounds,
  monthCells,
  monthTitleEn,
  todoDateText,
  todoGroups,
  todosInView,
} from '../src/lib/calendar.ts';

test('달 더하기·빼기 (해 넘김)', () => {
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
  assert.equal(addMonths('2026-03', -14), '2025-01');
  assert.equal(monthTitleEn('2026-12'), 'December 2026');
});

test('달력 칸은 월요일 시작, 7의 배수', () => {
  const dec = monthCells('2026-12'); // 12월 1일은 화요일
  assert.equal(dec[0], null);
  assert.equal(dec[1], '2026-12-01');
  assert.equal(dec.length % 7, 0);
  assert.equal(dec.filter(Boolean).length, 31);
  const nov = monthCells('2026-11'); // 11월 1일은 일요일 → 6줄
  assert.equal(nov.indexOf('2026-11-01'), 6);
  assert.equal(nov.length / 7, 6);
  assert.equal(monthCells('2027-02').filter(Boolean).length, 28);
});

test('설정에서 일요일 시작을 고르면 달력도 일요일부터', () => {
  const dec = monthCells('2026-12', 'sun'); // 12월 1일은 화요일 → 앞 빈칸 2개
  assert.equal(dec.indexOf('2026-12-01'), 2);
  const nov = monthCells('2026-11', 'sun'); // 11월 1일은 일요일 → 빈칸 없음
  assert.equal(nov[0], '2026-11-01');
  assert.equal(nov.length % 7, 0);
});

test('달 넘기기 끝: 방을 만든 달 ~ 이번 달 다음 달', () => {
  assert.deepEqual(monthBounds('2026-10', '2026-12-14'), { min: '2026-10', max: '2027-01' });
});

test('날짜별 첫 사진(먼저 올린 기록)과 개수', () => {
  const m = entriesByDay([
    { id: 'b', date: '2026-12-07', createdAt: 5 },
    { id: 'a', date: '2026-12-07', createdAt: 2 },
    { id: 'c', date: '2026-12-08', createdAt: 9 },
  ]);
  assert.equal(m.get('2026-12-07')?.first.id, 'a');
  assert.equal(m.get('2026-12-07')?.count, 2);
  assert.equal(m.get('2026-12-08')?.count, 1);
});

test('칸 이름', () => {
  assert.equal(dayCellName('2026-12-07', 2, ['꽃 사기', '치과'], '2026-12-07'), '12월 7일, 기록 2개, 할 일 꽃 사기, 치과, 오늘');
  assert.equal(dayCellName('2026-12-08', 0, [], '2026-12-07'), '12월 8일');
});

const today = '2026-12-14';
const td = (id: string, authorId: string, date: string, done = false, createdAt = 0) => ({ id, authorId, date, done, createdAt });
const todos = [
  td('oldLate', 'A', '2026-11-20'), // 지난달 못 한 일 → 이번 달 맨 위에 남음
  td('oldDone', 'A', '2026-11-25', true), // 지난달 끝낸 일 → 이번 달엔 안 보임
  td('late', 'A', '2026-12-10'),
  td('soon', 'A', '2026-12-20'),
  td('today', 'A', '2026-12-14'),
  td('done', 'A', '2026-12-02', true),
  td('pLate', 'B', '2026-12-01'),
  td('pNext', 'B', '2027-01-03'),
];

test('보고 있는 달 것만, 이번 달이면 지난 못 한 일도', () => {
  assert.deepEqual(todosInView(todos, '2026-12', today).map((t) => t.id), ['oldLate', 'late', 'soon', 'today', 'done', 'pLate']);
  assert.deepEqual(todosInView(todos, '2026-11', today).map((t) => t.id), ['oldLate', 'oldDone']); // 지난달을 볼 때는 그 달 것만
  assert.deepEqual(todosInView(todos, '2027-01', today).map((t) => t.id), ['pNext']);
});

test('이번 달에서 방금 끝낸 지난달 일은 이 달을 보는 동안 남는다', () => {
  const kept = new Set(['oldDone']);
  assert.ok(todosInView(todos, '2026-12', today, kept).some((t) => t.id === 'oldDone'));
  assert.ok(!todosInView(todos, '2026-12', today).some((t) => t.id === 'oldDone')); // 전부터 끝나 있던 건 안 보임
  assert.deepEqual(todosInView(todos, '2027-01', today, kept).map((t) => t.id), ['pNext']); // 다른 달에서는 그대로
});

test('내 묶음 위·상대 묶음 아래, 지난 일 → 앞으로 → 끝낸 일', () => {
  const g = todoGroups(todos, '2026-12', today, 'A');
  assert.deepEqual(g.mine.map((t) => t.id), ['oldLate', 'late', 'today', 'soon', 'done']);
  assert.deepEqual(g.partner.map((t) => t.id), ['pLate']);
  // B가 보면 B 것이 위
  assert.deepEqual(todoGroups(todos, '2026-12', today, 'B').mine.map((t) => t.id), ['pLate']);
});

test('날짜 자리: n일 지남 · 오늘 · 내일 · 12일 · 11월 30일', () => {
  assert.deepEqual(todoDateText({ date: '2026-11-20', done: false }, '2026-12', today), { text: '24일 지남', late: true });
  assert.deepEqual(todoDateText({ date: '2026-12-14', done: false }, '2026-12', today), { text: '오늘', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-15', done: false }, '2026-12', today), { text: '내일', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-20', done: false }, '2026-12', today), { text: '20일', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-02', done: true }, '2026-12', today), { text: '2일', late: false });
  assert.deepEqual(todoDateText({ date: '2027-01-03', done: false }, '2026-12', today), { text: '1월 3일', late: false });
});

test('다음 달로 넘어가면 지난 못 한 일이 n일 지남으로 맨 위에', () => {
  const jan = '2027-01-05';
  const g = todoGroups(todos, '2027-01', jan, 'A');
  assert.deepEqual(g.mine.map((t) => t.id), ['oldLate', 'late', 'today', 'soon']);
  assert.equal(todoDateText(g.mine[0], '2027-01', jan).text, '46일 지남');
});

/* ───────── 연속 일정 (2026-12-15) ───────── */
import { isValidEnd, todoBands, todoEnd } from '../src/lib/calendar.ts';

test('끝나는 날', () => {
  assert.equal(todoEnd({ date: '2026-12-20' }), '2026-12-20');
  assert.equal(todoEnd({ date: '2026-12-20', endDate: '2026-12-22' }), '2026-12-22');
  assert.equal(isValidEnd('2026-12-20', '2026-12-20'), false);
  assert.equal(isValidEnd('2026-12-20', '2026-12-21'), true);
  assert.equal(isValidEnd('2026-12-20', null), true);
});

test('연속 일정 날짜 글자: 범위 · 지남은 끝나는 날 기준', () => {
  const today = '2026-12-14';
  assert.deepEqual(todoDateText({ date: '2026-12-20', endDate: '2026-12-21', done: false }, '2026-12', today), { text: '12/20~12/21', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-12', endDate: '2026-12-15', done: false }, '2026-12', today), { text: '12/12~12/15', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-10', endDate: '2026-12-12', done: false }, '2026-12', today), { text: '2일 지남', late: true });
});

test('달을 넘는 연속 일정은 두 달 모두에 보인다', () => {
  const t = { id: 'trip', authorId: 'a', date: '2026-12-30', endDate: '2027-01-02', done: false, createdAt: 1 };
  assert.equal(todosInView([t], '2026-12', '2026-12-14').length, 1);
  assert.equal(todosInView([t], '2027-01', '2026-12-14').length, 1);
});

test('일정 글자: 주마다 조각, 이어짐 표시, 겹치면 모두 아래로 (하루짜리·끝낸 일도)', () => {
  const cells = monthCells('2026-12'); // 12/1은 화요일 → 첫 줄 [null, 1, 2, … 6]
  const bands = todoBands(
    [
      { id: 'a', date: '2026-12-05', endDate: '2026-12-08', done: false },
      { id: 'b', date: '2026-12-06', endDate: '2026-12-07', done: false },
      { id: 'c', date: '2026-12-06', done: true },
    ],
    cells,
  );
  assert.deepEqual(bands, [
    { id: 'a', row: 0, from: 5, to: 6, lane: 0, openLeft: false, openRight: true },
    { id: 'b', row: 0, from: 6, to: 6, lane: 1, openLeft: false, openRight: true },
    { id: 'c', row: 0, from: 6, to: 6, lane: 2, openLeft: false, openRight: false },
    { id: 'a', row: 1, from: 0, to: 1, lane: 0, openLeft: true, openRight: false },
    { id: 'b', row: 1, from: 0, to: 0, lane: 1, openLeft: true, openRight: false },
  ]);
});

/* ───────── 시간·종일 (2026-12-16) ───────── */
import { isValidTimes, shiftHour, sortTodos, todoTimeText } from '../src/lib/calendar.ts';

test('시간 글자: 종일은 없음, 오전·오후가 같으면 한 번만', () => {
  assert.equal(todoTimeText({}), '');
  assert.equal(todoTimeText({ startTime: '19:00', endTime: '21:30' }), '오후 7:00~9:30');
  assert.equal(todoTimeText({ startTime: '11:00', endTime: '13:05' }), '오전 11:00~오후 1:05');
  assert.equal(todoTimeText({ startTime: '00:00', endTime: '00:00' }), '오전 12:00');
});

test('시간이 맞는지: 둘 다 있거나 없고, 하루짜리는 끝이 앞서지 않는다', () => {
  assert.equal(isValidTimes('2026-12-18', null), true);
  assert.equal(isValidTimes('2026-12-18', null, '19:00', null), false);
  assert.equal(isValidTimes('2026-12-18', null, '19:00', '18:00'), false);
  assert.equal(isValidTimes('2026-12-18', '2026-12-19', '19:00', '09:00'), true);
  assert.equal(isValidTimes('2026-12-18', null, '25:00', '26:00'), false);
  assert.equal(shiftHour('23:30', 1), '23:59');
  assert.equal(shiftHour('00:20', -1), '00:00');
});

test('같은 날은 종일 → 시간 순', () => {
  const d = (id: string, startTime?: string) => ({ id, authorId: 'A', date: '2026-12-18', startTime, done: false, createdAt: 0 });
  assert.deepEqual(sortTodos([d('late', '19:00'), d('early', '09:00'), d('all')]).map((t) => t.id), ['all', 'early', 'late']);
});

import { BAND_MAX, moreOn } from '../src/lib/calendar.ts';
test('하루 세 개까지, 나머지는 +n개', () => {
  const cells = monthCells('2026-12');
  const five = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, date: '2026-12-18', createdAt: i }));
  const bands = todoBands(five, cells); // 12/18은 셋째 줄 금요일(4)
  assert.equal(bands.filter((b) => b.lane < BAND_MAX).length, 3);
  assert.equal(moreOn(bands, 2, 4), 2);
  assert.equal(moreOn(bands, 2, 5), 0);
  assert.equal(moreOn(todoBands(five.slice(0, 3), cells), 2, 4), 0);
});
