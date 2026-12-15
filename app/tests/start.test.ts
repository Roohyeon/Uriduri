import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clashResult, linkResult, loginKind, nextStep, prevStep, resumeStep, slideDir, stepDots } from '../src/lib/start.ts';
import { INVITE_TTL_MS, inviteStatus } from '../src/lib/invite.ts';

test('단계 점: 방 만드는 사람 4개, 초대받은 사람 3개', () => {
  assert.deepEqual(stepDots('nickname', false), { at: 1, total: 4 });
  assert.deepEqual(stepDots('anniversary', false), { at: 3, total: 4 });
  assert.deepEqual(stepDots('login', false), { at: 4, total: 4 });
  assert.deepEqual(stepDots('gender', true), { at: 2, total: 3 });
  assert.deepEqual(stepDots('login', true), { at: 3, total: 3 });
});

test('다음 단계: 초대받은 사람은 사귄 날을 묻지 않는다', () => {
  assert.equal(nextStep('intro', false), 'nickname');
  assert.equal(nextStep('gender', false), 'anniversary');
  assert.equal(nextStep('anniversary', false), 'login');
  assert.equal(nextStep('gender', true), 'login');
});

test('뒤로: 앞 단계로, 로그인은 온 길로', () => {
  assert.equal(prevStep('nickname', false, false), 'intro');
  assert.equal(prevStep('nickname', true, false), 'invite');
  assert.equal(prevStep('login', false, true), 'anniversary');
  assert.equal(prevStep('login', false, false), 'nickname'); // 이미 계정이 있어요
  assert.equal(prevStep('login', true, false), 'gender');
});

test('미는 방향: 앞으로는 fwd, 뒤로는 back', () => {
  assert.equal(slideDir('nickname', 'gender'), 'fwd');
  assert.equal(slideDir('login', 'anniversary'), 'back');
  assert.equal(slideDir(null, 'gender'), null);
});

test('다시 열면 멈춘 단계부터, 없으면 로그인한 적 있으면 로그인, 아니면 온보딩', () => {
  assert.equal(resumeStep('gender', false), 'gender');
  assert.equal(resumeStep(null, true), 'login');
  assert.equal(resumeStep(null, false), 'intro');
});

test('로그인 화면 모양', () => {
  assert.equal(loginKind({ invited: true, hadLogin: true, signingUp: false }), 'invited');
  assert.equal(loginKind({ invited: false, hadLogin: true, signingUp: false }), 'relogin');
  assert.equal(loginKind({ invited: false, hadLogin: true, signingUp: true }), 'first');
  assert.equal(loginKind({ invited: false, hadLogin: false, signingUp: false }), 'first');
});

test('못 쓰는 링크 창: 시각을 바꿔 24시간 지난 링크 · 이미 쓴 링크 · 꽉 찬 방 · 이미 방이 있는 계정', () => {
  const inv = { token: 't', roomId: 'r1', createdAt: 0 };
  const ctx = { now: 1000, userId: 'b', memberCount: 1 };
  assert.equal(linkResult(inviteStatus(inv, ctx)), 'join');
  assert.equal(linkResult(inviteStatus(inv, { ...ctx, now: INVITE_TTL_MS - 1 })), 'join');
  assert.equal(linkResult(inviteStatus(inv, { ...ctx, now: INVITE_TTL_MS })), 'bad-link');
  assert.equal(linkResult(inviteStatus({ ...inv, usedBy: 'c' }, ctx)), 'bad-link');
  assert.equal(linkResult(inviteStatus({ ...inv, revokedAt: 10 }, ctx)), 'bad-link');
  assert.equal(linkResult(inviteStatus(undefined, ctx)), 'bad-link');
  assert.equal(linkResult(inviteStatus(inv, { ...ctx, memberCount: 2 })), 'room-full');
  assert.equal(linkResult(inviteStatus(inv, { ...ctx, userRoomId: 'r2' })), 'has-room');
  assert.equal(linkResult(inviteStatus(inv, { ...ctx, userRoomId: 'r1' })), 'home');
});

test('둘이 각자 방을 만들었을 때: 나 혼자면 지우고 들어가기, 못 쓰는 링크면 그 창 먼저 (prd 6-4)', () => {
  assert.equal(clashResult('ok', true), 'can-switch');
  assert.equal(clashResult('ok', false), 'has-room');
  assert.equal(clashResult('expired', true), 'bad-link');
  assert.equal(clashResult('used', false), 'bad-link');
  assert.equal(clashResult('full', true), 'room-full');
  assert.equal(clashResult(undefined, true), 'has-room');
});
