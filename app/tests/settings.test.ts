import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampYmd, deleteConfirmed, isoToYmd, sinceText, wheelBounds, ymdToIso } from '../src/lib/settings.ts';

const TODAY = '2026-12-14';

test('사귄 날 휠: 그 달에 없는 날은 고를 수 없다 (2월 31일 → 2월 28일, 윤년 29일)', () => {
  assert.deepEqual(wheelBounds([2025, 2, 1], TODAY).day, [1, 28]);
  assert.deepEqual(wheelBounds([2024, 2, 1], TODAY).day, [1, 29]);
  assert.deepEqual(wheelBounds([2025, 4, 1], TODAY).day, [1, 30]);
  assert.deepEqual(clampYmd([2025, 2, 31], TODAY), [2025, 2, 28]);
  assert.deepEqual(clampYmd([2024, 2, 31], TODAY), [2024, 2, 29]);
  assert.deepEqual(clampYmd([2025, 4, 31], TODAY), [2025, 4, 30]);
});

test('사귄 날 휠: 미래 날짜는 고를 수 없다', () => {
  // 올해는 이번 달까지, 이번 달은 오늘까지
  assert.deepEqual(wheelBounds([2026, 1, 1], TODAY).month, [1, 12]);
  assert.deepEqual(wheelBounds([2026, 12, 1], TODAY).day, [1, 14]);
  assert.deepEqual(wheelBounds([2026, 11, 1], TODAY).day, [1, 30]);
  assert.deepEqual(clampYmd([2026, 12, 25], TODAY), [2026, 12, 14]);
  assert.deepEqual(clampYmd([2027, 3, 1], TODAY), [2026, 3, 1]);
  // 6월 14일이 오늘이면 올해 7월 이후는 막힌다
  assert.deepEqual(wheelBounds([2026, 1, 1], '2026-06-14').month, [1, 6]);
  assert.deepEqual(clampYmd([2026, 9, 30], '2026-06-14'), [2026, 6, 14]);
});

test('사귄 날 휠: 해는 2015년부터, 저장된 날이 더 앞이면 그 해부터', () => {
  assert.deepEqual(wheelBounds([2020, 1, 1], TODAY).year, [2015, 2026]);
  assert.deepEqual(clampYmd([2010, 5, 5], TODAY), [2015, 5, 5]);
  assert.deepEqual(clampYmd([2010, 5, 5], TODAY, 2010), [2010, 5, 5]);
});

test('날짜 바꾸기와 보이는 글', () => {
  assert.deepEqual(isoToYmd('2025-10-25'), [2025, 10, 25]);
  assert.equal(ymdToIso([2025, 3, 7]), '2025-03-07');
  assert.equal(sinceText('2025-03-07'), '2025. 3. 7');
});

test('방 지우기: 삭제를 정확히 적어야 켜진다', () => {
  assert.equal(deleteConfirmed('삭제'), true);
  assert.equal(deleteConfirmed(' 삭제 '), true);
  assert.equal(deleteConfirmed(''), false);
  assert.equal(deleteConfirmed('삭'), false);
  assert.equal(deleteConfirmed('삭제해'), false);
  assert.equal(deleteConfirmed('delete'), false);
});
