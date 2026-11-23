import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inWeek, issueNo, pickBriefs, pickFront, weekDays, weekOfMonth, weekStart } from '../src/lib/news.ts';

const it = (id: string, date: string, createdAt = 0) => ({ id, date, createdAt });

test('한 주는 월요일부터 일요일', () => {
  assert.equal(weekStart('2026-11-23'), '2026-11-23'); // 월
  assert.equal(weekStart('2026-11-29'), '2026-11-23'); // 일
  assert.deepEqual(weekDays('2026-11-25'), ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']);
});

test('일요일 시작이면 일요일부터 토요일', () => {
  assert.equal(weekStart('2026-11-22', 'sun'), '2026-11-22'); // 일
  assert.equal(weekStart('2026-11-28', 'sun'), '2026-11-22'); // 토
  assert.equal(weekStart('2026-11-29', 'sun'), '2026-11-29'); // 다음 주 일요일
  assert.deepEqual(weekDays('2026-11-25', 'sun'), ['2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28']);
  // 일요일 시작: 가운데 날(수요일) 기준 — 2026-11-29(일) ~ 12-05: 수요일 12-02 → 12월 1주차
  assert.deepEqual(weekOfMonth('2026-11-29', 'sun'), { month: 12, week: 1 });
  assert.equal(issueNo('2026-11-22', '2026-11-23', 'sun'), 1); // 같은 주(일요일 시작)
});

test('N월 N주차는 목요일이 속한 달 기준', () => {
  assert.deepEqual(weekOfMonth('2026-11-23'), { month: 11, week: 4 });
  // 2026-12-28(월) ~ 2027-01-03(일): 목요일 12-31 → 12월 5주차
  assert.deepEqual(weekOfMonth('2027-01-02'), { month: 12, week: 5 });
  // 2026-11-30(월) ~ 12-06: 목요일 12-03 → 12월 1주차
  assert.deepEqual(weekOfMonth('2026-11-30'), { month: 12, week: 1 });
});

test('제 N호: 사귄 날이 있는 주가 1호', () => {
  assert.equal(issueNo('2026-11-25', '2026-11-23'), 1); // 같은 주
  assert.equal(issueNo('2026-11-22', '2026-11-23'), 2); // 지난주 일요일
  assert.equal(issueNo('2026-12-25', '2026-11-23'), 1); // 미래 날짜
});

test('1면: 글이 가장 많은 날, 같으면 최근 날짜, 그날 가장 늦게 쓴 글', () => {
  const week = [it('a', '2026-11-23', 1), it('b', '2026-11-23', 5), it('c', '2026-11-25', 2), it('d', '2026-11-26', 3)];
  assert.deepEqual(pickFront(week), { date: '2026-11-23', item: week[1] });
  const tie = [it('a', '2026-11-23'), it('c', '2026-11-25'), it('d', '2026-11-24')];
  assert.equal(pickFront(tie)?.date, '2026-11-25');
  assert.equal(pickFront([]), undefined);
});

test('이번 주 글만, 단신은 1면 빼고 최근 순 3개', () => {
  const all = [it('old', '2026-11-22'), it('a', '2026-11-23', 1), it('b', '2026-11-24', 1), it('c', '2026-11-24', 9), it('d', '2026-11-29'), it('next', '2026-11-30')];
  const week = inWeek(all, '2026-11-25');
  assert.deepEqual(week.map((x) => x.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(pickBriefs(week, 'b').map((x) => x.id), ['d', 'c', 'a']);
});
