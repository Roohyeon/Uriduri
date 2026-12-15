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
  todoDays,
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
  assert.equal(dayCellName('2026-12-07', 2, true, '2026-12-07'), '12월 7일, 기록 2개, 할 일 있음, 오늘');
  assert.equal(dayCellName('2026-12-08', 0, false, '2026-12-07'), '12월 8일');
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

test('할 일 점은 그 달의 못 한 일', () => {
  assert.deepEqual([...todoDays(todos, '2026-12')].sort(), ['2026-12-01', '2026-12-10', '2026-12-14', '2026-12-20']);
});

test('다음 달로 넘어가면 지난 못 한 일이 n일 지남으로 맨 위에', () => {
  const jan = '2027-01-05';
  const g = todoGroups(todos, '2027-01', jan, 'A');
  assert.deepEqual(g.mine.map((t) => t.id), ['oldLate', 'late', 'today', 'soon']);
  assert.equal(todoDateText(g.mine[0], '2027-01', jan).text, '46일 지남');
});

/* ───────── 연속 일정 (2026-12-15) ───────── */
import { isValidEnd, nightsText, todoBands, todoEnd } from '../src/lib/calendar.ts';

test('끝나는 날과 n박 n+1일', () => {
  assert.equal(todoEnd({ date: '2026-12-20' }), '2026-12-20');
  assert.equal(todoEnd({ date: '2026-12-20', endDate: '2026-12-22' }), '2026-12-22');
  assert.equal(nightsText('2026-12-20', '2026-12-21'), '1박 2일');
  assert.equal(nightsText('2026-12-20', '2026-12-22'), '2박 3일');
  assert.equal(isValidEnd('2026-12-20', '2026-12-20'), false);
  assert.equal(isValidEnd('2026-12-20', '2026-12-21'), true);
  assert.equal(isValidEnd('2026-12-20', null), true);
});

test('연속 일정 날짜 글자: 범위 · 지남은 끝나는 날 기준', () => {
  const today = '2026-12-14';
  assert.deepEqual(todoDateText({ date: '2026-12-20', endDate: '2026-12-21', done: false }, '2026-12', today), { text: '12/20~12/21 · 1박 2일', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-12', endDate: '2026-12-15', done: false }, '2026-12', today), { text: '12/12~12/15 · 3박 4일', late: false });
  assert.deepEqual(todoDateText({ date: '2026-12-10', endDate: '2026-12-12', done: false }, '2026-12', today), { text: '2일 지남', late: true });
});

test('달을 넘는 연속 일정은 두 달 모두에 보인다, 점 대신 띠', () => {
  const t = { id: 'trip', authorId: 'a', date: '2026-12-30', endDate: '2027-01-02', done: false, createdAt: 1 };
  assert.equal(todosInView([t], '2026-12', '2026-12-14').length, 1);
  assert.equal(todosInView([t], '2027-01', '2026-12-14').length, 1);
  assert.equal(todoDays([t], '2026-12').size, 0);
});

test('띠: 주마다 조각, 이어짐 표시, 겹치면 다음 줄', () => {
  const cells = monthCells('2026-12'); // 12/1은 화요일 → 첫 줄 [null, 1, 2, … 6]
  const bands = todoBands(
    [
      { id: 'a', date: '2026-12-05', endDate: '2026-12-08', done: false },
      { id: 'b', date: '2026-12-06', endDate: '2026-12-07', done: false },
      { id: 'c', date: '2026-12-06', endDate: '2026-12-07', done: true },
    ],
    cells,
  );
  assert.deepEqual(bands, [
    { id: 'a', row: 0, from: 5, to: 6, lane: 0, openLeft: false, openRight: true },
    { id: 'b', row: 0, from: 6, to: 6, lane: 1, openLeft: false, openRight: true },
    { id: 'a', row: 1, from: 0, to: 1, lane: 0, openLeft: true, openRight: false },
    { id: 'b', row: 1, from: 0, to: 0, lane: 1, openLeft: true, openRight: false },
  ]);
});
