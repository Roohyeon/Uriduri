import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeArticle, hasFiveW, partOfDay, prefillFiveW } from '../src/lib/fiveW.ts';

const full = { when: '12월 2일 저녁', where: '망원시장', who: '도윤', what: '떡볶이를 먹었다', how: '줄을 서서 기다렸다', why: '추운 날이라 따뜻한 게 당겼다' };

test('기획서 예시 문장', () => {
  assert.equal(composeArticle(full, 0), '12월 2일 저녁, 망원시장에서 도윤과 떡볶이를 먹었다. 줄을 서서 기다렸다. 추운 날이라 따뜻한 게 당겼기 때문이다.');
});

test('채운 칸만 넣는다', () => {
  assert.equal(composeArticle({ what: '영화를 봤다' }, 0), '영화를 봤다.');
  assert.equal(composeArticle({ who: '하나', where: '성수' }, 0), '성수에서 하나와 만났다.');
  assert.equal(composeArticle({}, 0), '');
});

test('문장 틀이 바뀌어도 내용은 다 들어간다', () => {
  for (const v of [1, 2]) {
    const s = composeArticle(full, v);
    for (const w of ['12월 2일 저녁', '망원시장', '도윤', '떡볶이를 먹었다', '줄을 서서 기다렸다', '추운 날이라']) assert.ok(s.includes(w), `${v}: ${s}`);
  }
  assert.notEqual(composeArticle(full, 0), composeArticle(full, 1));
});

test('미리 채우는 칸과 때', () => {
  assert.deepEqual(prefillFiveW('2026-12-02', 19, '도윤'), { when: '12월 2일 저녁', who: '도윤' });
  assert.equal(partOfDay(8), '아침');
  assert.equal(partOfDay(13), '낮');
  assert.equal(partOfDay(23), '밤');
  assert.equal(hasFiveW({ when: ' ' }), false);
  assert.equal(hasFiveW({ why: '그냥' }), true);
});
