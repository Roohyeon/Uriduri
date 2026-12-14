// 초대 링크 규칙 (R2, R3, D25) — 순수 함수
export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;

export type InviteStatus = 'ok' | 'expired' | 'used' | 'full' | 'other_room' | 'member' | 'not_found';

export type InviteRow = {
  token: string;
  roomId: string;
  createdAt: number; // ms
  usedBy?: string;
  revokedAt?: number;
};

/** 초대 링크 끝 글자: 8자, 헷갈리는 글자(0·O·1·l·I) 없이 (2026-12-14 사용자 요청: 링크가 너무 길어요).
 *  56가지 글자 8개 → 약 97조 가지. 링크는 1회용·24시간이라 이 정도면 짐작해 들어올 수 없다 */
export const TOKEN_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export const TOKEN_LEN = 8;
export function newToken(rand: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  let out = '';
  const limit = 256 - (256 % TOKEN_CHARS.length); // 고르게 뽑으려고 남는 값은 버린다
  while (out.length < TOKEN_LEN) {
    for (const b of rand(16)) {
      if (b < limit) out += TOKEN_CHARS[b % TOKEN_CHARS.length];
      if (out.length === TOKEN_LEN) break;
    }
  }
  return out;
}

/**
 * 초대 링크를 열었을 때 상태.
 * 순서: 없음 → 이미 이 방 멤버(안내 없이 열기) → 다른 방 소속 → 방 가득 → 사용됨 → 새 링크로 무효 → 만료
 */
export function inviteStatus(
  inv: InviteRow | undefined,
  ctx: { now: number; userId: string; userRoomId?: string; memberCount: number },
): InviteStatus {
  if (!inv) return 'not_found';
  if (ctx.userRoomId === inv.roomId) return 'member';
  if (ctx.userRoomId) return 'other_room';
  if (ctx.memberCount >= 2) return 'full';
  if (inv.usedBy) return 'used';
  if (inv.revokedAt !== undefined) return 'expired'; // 새 링크를 만들면 이전 링크는 만료 안내 (R2)
  if (ctx.now - inv.createdAt >= INVITE_TTL_MS) return 'expired';
  return 'ok';
}

/**
 * 붙여 넣은 초대 링크나 코드에서 토큰을 꺼낸다. 앞뒤 공백·카톡 문구가 섞여 있어도 된다.
 * 예: "https://uriduri.app/i/AbC…(43자)", "AbC…(43자)"
 */
export function parseInviteInput(text: string): string | null {
  const t = text.trim();
  // 지금 링크(8자)와 예전 링크(43자) 둘 다
  const inUrl = /\/i\/([A-Za-z0-9_-]{43}|[A-Za-z0-9]{8})(?![A-Za-z0-9_-])/.exec(t);
  if (inUrl) return inUrl[1];
  return /^([A-Za-z0-9_-]{43}|[A-Za-z0-9]{8})$/.test(t) ? t : null;
}
