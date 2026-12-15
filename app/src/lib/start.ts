// 처음 들어오는 길 (v7, dev/uriduri/prompts/05-처음-들어오는-길.md) — 순수 함수
// 방 만드는 사람: 온보딩 → 닉네임 → 성별 → 사귄 날 → 로그인 → 방이 생겼어요
// 초대받은 사람:   초대 → 온보딩 → 닉네임 → 성별 → 로그인 → 방에 들어가요
import type { InviteStatus } from './invite';

export type SetupStep = 'intro' | 'nickname' | 'gender' | 'anniversary' | 'login';

const MAKER: SetupStep[] = ['nickname', 'gender', 'anniversary', 'login'];
const INVITED: SetupStep[] = ['nickname', 'gender', 'login'];

/** 단계 점: 방 만드는 사람 4개, 초대받은 사람 3개. at은 1부터 */
export function stepDots(step: SetupStep, invited: boolean): { at: number; total: number } {
  const order = invited ? INVITED : MAKER;
  return { at: order.indexOf(step) + 1, total: order.length };
}

/** [다음]을 누르면 갈 단계. 초대받은 사람은 사귄 날을 묻지 않는다 */
export function nextStep(step: SetupStep, invited: boolean): SetupStep {
  if (step === 'intro') return 'nickname';
  const order = invited ? INVITED : MAKER;
  return order[Math.min(order.indexOf(step) + 1, order.length - 1)];
}

/**
 * ‹ 를 누르면 갈 곳. 'invite'는 초대 화면.
 * 로그인에서 뒤로: 사귄 날까지 왔으면 사귄 날, `이미 계정이 있어요`로 왔으면 닉네임
 */
export function prevStep(step: SetupStep, invited: boolean, sinceDone: boolean): SetupStep | 'invite' {
  if (step === 'nickname') return invited ? 'invite' : 'intro';
  if (step === 'login') return invited ? 'gender' : sinceDone ? 'anniversary' : 'nickname';
  if (step === 'anniversary') return 'gender';
  return 'nickname';
}

/** 단계를 옮길 때 미는 방향 (앞으로는 왼쪽, 뒤로는 오른쪽) */
const ORDER: SetupStep[] = ['intro', 'nickname', 'gender', 'anniversary', 'login'];
export function slideDir(from: SetupStep | null, to: SetupStep): 'fwd' | 'back' | null {
  if (!from || from === to) return null;
  return ORDER.indexOf(to) > ORDER.indexOf(from) ? 'fwd' : 'back';
}

/** 로그인 전에 앱을 열었을 때 갈 곳: 멈춘 단계 → 전에 로그인한 적 있으면 로그인 → 온보딩 */
export function resumeStep(saved: SetupStep | null, hadLogin: boolean): SetupStep {
  return saved ?? (hadLogin ? 'login' : 'intro');
}

/** 로그인 화면 모양: 초대받은 사람 / 다시 로그인(로그아웃·방 지운 뒤) / 처음 */
export function loginKind(ctx: { invited: boolean; hadLogin: boolean; signingUp: boolean }): 'invited' | 'relogin' | 'first' {
  if (ctx.invited) return 'invited';
  return ctx.hadLogin && !ctx.signingUp ? 'relogin' : 'first';
}

export type LinkResult = 'join' | 'home' | 'bad-link' | 'room-full' | 'has-room' | 'can-switch';

/** 로그인한 뒤 초대 링크 상태 → 할 일. 못 쓰는 링크는 가운데 창 */
export function linkResult(s: InviteStatus): LinkResult {
  switch (s) {
    case 'ok': return 'join';
    case 'member': return 'home';
    case 'other_room': return 'has-room';
    case 'full': return 'room-full';
    default: return 'bad-link'; // 24시간 지남 · 이미 씀 · 새 링크로 바뀜 · 없음
  }
}

/**
 * 이미 내 방이 있는데 상대 링크를 열었을 때 (prd 6-4, 2026-12-15).
 * ifFree: 내 방이 없다고 치면 그 링크 상태. 못 쓰는 링크면 그 창이 먼저, 쓸 수 있고 내 방에 나 혼자면 [내 방 지우고 들어가기]
 */
export function clashResult(ifFree: InviteStatus | undefined, alone: boolean | undefined): LinkResult {
  const r = ifFree ? linkResult(ifFree) : 'has-room';
  if (r === 'bad-link' || r === 'room-full') return r;
  return r === 'join' && alone ? 'can-switch' : 'has-room';
}

export const LINK_DIALOG: Record<'bad-link' | 'room-full' | 'has-room', { title: string; button: string }> = {
  'bad-link': { title: '더 쓸 수 없는 링크예요', button: '처음으로' },
  'room-full': { title: '이미 두 사람이 쓰는 방이에요', button: '처음으로' },
  'has-room': { title: '이미 우리 방이 있어요', button: '우리 방으로' },
};
