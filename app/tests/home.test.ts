import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homePage, homeWeek, OTHER_MAX } from '../src/lib/home.ts';

const e = (id: string, date: string, createdAt: number) => ({ id, date, createdAt });
const week = {
  entries: [e('a', '2026-12-07', 1), e('b', '2026-12-08', 5), e('c', '2026-12-09', 3), e('d', '2026-12-10', 4)],
  hearts: [{ entryId: 'b' }, { entryId: 'b' }, { entryId: 'c' }],
  replies: [{ entryId: 'd' }],
  front: { week: '2026-12-07', entryId: 'b' },
};

test('이번 주는 월요일 0시부터 일요일 끝까지 (기기 시간대)', () => {
  assert.equal(homeWeek(new Date(2026, 11, 13, 23, 59)), '2026-12-07'); // 일요일 밤
  assert.equal(homeWeek(new Date(2026, 11, 14, 0, 0)), '2026-12-14'); // 다음 월요일 0시
});

test('1면과 다른 기사 2개, 1면은 빠지고 최근에 올린 순', () => {
  const p = homePage(week, '2026-12-07');
  assert.equal(p.front?.id, 'b');
  assert.equal(p.others.length, OTHER_MAX);
  assert.deepEqual(p.others.map((o) => o.entry.id), ['d', 'c']);
  assert.deepEqual(p.others.map((o) => [o.hearts, o.replies]), [[0, 1], [1, 0]]);
});

test('1면 기록이 지워졌으면 1면 없음, 다른 기사는 그대로', () => {
  const p = homePage({ ...week, entries: week.entries.filter((x) => x.id !== 'b') }, '2026-12-07');
  assert.equal(p.front, null);
  assert.deepEqual(p.others.map((o) => o.entry.id), ['d', 'c']);
});

test('1면이 없으면 모든 기록이 다른 기사 후보', () => {
  const p = homePage({ ...week, front: null }, '2026-12-07');
  assert.equal(p.front, null);
  assert.deepEqual(p.others.map((o) => o.entry.id), ['b', 'd']);
});

test('다음 주 월요일이 되면 1면이 비고 다른 기사도 새 주 것만', () => {
  const monday = homeWeek(new Date(2026, 11, 14, 9, 0));
  const next = { entries: [...week.entries, e('n', '2026-12-14', 9)], hearts: [], replies: [], front: week.front };
  const p = homePage(next, monday);
  assert.equal(p.front, null); // 지난주 1면은 이번 주 1면이 아니다
  assert.deepEqual(p.others.map((o) => o.entry.id), ['n']);
});

test('기록이 없으면 1면도 다른 기사도 없다', () => {
  assert.deepEqual(homePage({ entries: [], hearts: [], replies: [], front: null }, '2026-12-07'), { front: null, others: [] });
});
