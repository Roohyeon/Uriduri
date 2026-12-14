// 화면은 여기의 backend만 부른다. 묶음 5에서 Supabase 구현으로 바꿔 끼운다.
import { createLocalBackend, localPerson } from './local';
import type { Backend } from './types';

export const backend: Backend = createLocalBackend();
export * from './types';

/** 이 기기에서 마지막으로 쓴 로그인 방식 (R1, D28) — 로그인 방식과 상관없이 기기에 남긴다 */
// 로컬 모드는 한 브라우저에서 A·B 두 사람을 흉내 내므로 사람마다 따로 기억한다
const lastKey = () => (backend.mode === 'local' ? `uriduri.lastProvider.${localPerson()}` : 'uriduri.lastProvider');
export const lastProvider = (): 'kakao' | 'google' | null => {
  try {
    const v = localStorage.getItem(lastKey());
    return v === 'kakao' || v === 'google' ? v : null;
  } catch {
    return null;
  }
};
export const rememberProvider = (p: 'kakao' | 'google') => {
  try { localStorage.setItem(lastKey(), p); } catch { /* 저장 못 해도 로그인은 됨 */ }
};
/** 탈퇴하면 이 기기의 지난 로그인 방식도 잊는다 (다음엔 처음부터) */
export const forgetProvider = () => {
  try { localStorage.removeItem(lastKey()); } catch { /* 없음 */ }
};

/** 이 기기에서 지난번과 다른 방식으로 로그인했을 때 지난 방식 (R1, D28 "혹시 다른 방식으로…" 안내용) */
const SUSPECT = 'uriduri.suspectProvider';
export const suspectProvider = {
  get: (): 'kakao' | 'google' | null => {
    const v = sessionStorage.getItem(SUSPECT);
    return v === 'kakao' || v === 'google' ? v : null;
  },
  /** 로그인 직전에 부른다 */
  check: (now: 'kakao' | 'google') => {
    const prev = lastProvider();
    if (prev && prev !== now) sessionStorage.setItem(SUSPECT, prev);
    else sessionStorage.removeItem(SUSPECT);
  },
  clear: () => sessionStorage.removeItem(SUSPECT),
};

// ───────── 로그인 전에 적은 값 (v7 처음 들어오는 길, 2026-12-14) ─────────
// 로그인은 맨 끝이라, 그 전에 적은 값은 기기에 들고 있다가 로그인하는 순간 저장한다.
// 앱을 닫았다 열어도 멈춘 단계와 적은 값이 남게 localStorage에 둔다(예전에는 sessionStorage).
// 로컬 모드는 한 브라우저에서 A·B 두 사람을 흉내 내므로 사람마다 따로 기억한다.
const scoped = (key: string) => (backend.mode === 'local' ? `${key}.${localPerson()}` : key);
function keep(key: string) {
  return {
    get: (): string | null => {
      try { return localStorage.getItem(scoped(key)); } catch { return null; }
    },
    set: (v: string) => {
      try { localStorage.setItem(scoped(key), v); } catch { /* 못 남겨도 지금 화면은 된다 */ }
    },
    clear: () => {
      try { localStorage.removeItem(scoped(key)); } catch { /* 없음 */ }
    },
  };
}

/** 초대 링크로 들어왔다가 로그인하는 동안 토큰을 기억 (R3, D33) */
export const pendingInvite = keep('uriduri.pendingInvite');

/** 방 만들기 전에 고른 사귄 날 (D37) — 방을 만들 때 함께 보낸다 */
export const pendingAnniversary = keep('uriduri.pendingAnniversary');

/** 로그인 전에 입력한 닉네임 — 로그인 직후 계정에 저장한다 */
export const pendingNickname = keep('uriduri.pendingNickname');

/** 로그인 전에 고른 성별 (2026-12-03, 기획서 4장) — 닉네임 알약 색에만 쓴다. 로그인 직후 계정에 저장한다 */
const genderStore = keep('uriduri.pendingGender');
export const pendingGender = {
  get: (): 'female' | 'male' | null => {
    const v = genderStore.get();
    return v === 'female' || v === 'male' ? v : null;
  },
  set: (g: 'female' | 'male') => genderStore.set(g),
  clear: genderStore.clear,
};

/** 처음 들어오는 길에서 멈춘 단계 (앱을 닫았다 열면 여기부터) */
const stepStore = keep('uriduri.pendingStep');
export type PendingStep = 'intro' | 'nickname' | 'gender' | 'anniversary' | 'login';
export const pendingStep = {
  get: (): PendingStep | null => {
    const v = stepStore.get();
    return v === 'intro' || v === 'nickname' || v === 'gender' || v === 'anniversary' || v === 'login' ? v : null;
  },
  set: (s: PendingStep) => stepStore.set(s),
  clear: stepStore.clear,
};

/** 로그인을 마쳤거나 처음으로 돌아갈 때 로그인 전에 적은 값을 모두 비운다 */
export function clearPending() {
  pendingInvite.clear();
  pendingAnniversary.clear();
  pendingNickname.clear();
  pendingGender.clear();
  pendingStep.clear();
}

/** 이 기기에서 앱 소개를 본 적 있는지 — 본 사람은 스플래시 뒤 바로 로그인으로 (2026-11-18 사용자 결정) */
const onboardedKey = () => (backend.mode === 'local' ? `uriduri.onboarded.${localPerson()}` : 'uriduri.onboarded');
export const onboarded = {
  get: (): boolean => {
    try { return localStorage.getItem(onboardedKey()) === '1'; } catch { return false; }
  },
  set: () => {
    try { localStorage.setItem(onboardedKey(), '1'); } catch { /* 못 남겨도 다음에 소개를 한 번 더 볼 뿐 */ }
  },
};
