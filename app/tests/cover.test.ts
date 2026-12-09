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

import { pickFrontPage, pickState } from '../src/lib/cover.ts';

const pk = (id: string, date: string, createdAt: number, picks: [string, number][] = []) => ({ id, date, createdAt, picks: picks.map(([userId, at]) => ({ userId, at })) });

test('1면: 둘 다 지정한 기사 글 → 여러 편이면 나중에 둘 다 누른 것', () => {
  const list = [
    pk('a', '2026-12-01', 1, [['A', 10], ['B', 50]]),
    pk('b', '2026-12-02', 2, [['A', 30], ['B', 40]]),
    pk('c', '2026-12-03', 3, [['A', 99]]),
  ];
  const f = pickFrontPage(list, ['A', 'B']);
  assert.equal(f?.item.id, 'a');
  assert.equal(f?.chosen, true);
});

test('1면: 둘 다 지정한 게 없으면 가장 최근 기사 글 (한 사람만 누른 건 안 됨)', () => {
  const list = [pk('a', '2026-12-01', 1, [['A', 10]]), pk('b', '2026-12-02', 2)];
  assert.deepEqual(pickFrontPage(list, ['A', 'B']), { item: list[1], chosen: false });
  assert.equal(pickFrontPage([], ['A', 'B']), undefined);
});

test('대표 단추 상태', () => {
  assert.equal(pickState([], 'A', 'B'), 'none');
  assert.equal(pickState([{ userId: 'A' }], 'A', 'B'), 'mine');
  assert.equal(pickState([{ userId: 'B' }], 'A', 'B'), 'theirs');
  assert.equal(pickState([{ userId: 'A' }, { userId: 'B' }], 'A', 'B'), 'both');
});

import { partnerPickNotice } from '../src/lib/cover.ts';

test('홈 알림 띠: 상대만 고른 것 중 가장 나중 것, 이미 본 것·내가 고른 것은 빼기', () => {
  const list = [
    pk('a', '2026-12-01', 1, [['B', 10]]),
    pk('b', '2026-12-02', 2, [['B', 30]]),
    pk('c', '2026-12-03', 3, [['B', 40], ['A', 45]]), // 나도 골랐다 → 알리지 않음
  ];
  assert.equal(partnerPickNotice(list, 'A', 'B', 0)?.item.id, 'b');
  assert.equal(partnerPickNotice(list, 'A', 'B', 30), undefined); // 30까지 봤다
  assert.equal(partnerPickNotice(list, 'A', undefined, 0), undefined); // 상대가 아직 없다
});
