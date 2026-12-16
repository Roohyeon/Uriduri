// 본 내용 기억하기 (2026-12-16 대표 요청): 화면을 옮기거나 앱을 다시 열면 지난번 내용을 먼저 보여 주고 뒤에서 새로 부른다.
// - 지금 켜져 있는 동안은 메모리에 전부, 다음에 열 때를 위해서는 자리(slot)마다 하나씩만 이 기기(localStorage)에 둔다.
// - 로그인한 사람·방이 바뀌거나 로그아웃하면 모두 지운다 (setViewOwner). 주인이 없을 때는 아무것도 남기지 않는다.
const PREFIX = 'uriduri.view.';
const mem = new Map<string, unknown>();
let owner: string | null = null;

const lsGet = (k: string): string | null => {
  try { return localStorage.getItem(k); } catch { return null; }
};

export function clearViews(): void {
  mem.clear();
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* 없음 */ }
}

/** 지금 보는 사람과 방. 지난번과 다르면 남은 것을 지운다 */
export function setViewOwner(next: string | null): void {
  if (next === owner && next !== null) return;
  if (!next || lsGet(`${PREFIX}owner`) !== next) clearViews();
  owner = next;
  if (next) {
    try { localStorage.setItem(`${PREFIX}owner`, next); } catch { /* 못 남기면 다음에 새로 부를 뿐 */ }
  }
}

export function peekView<T>(slot: string, key = ''): T | undefined {
  const id = `${slot}:${key}`;
  if (mem.has(id)) return mem.get(id) as T;
  const raw = lsGet(PREFIX + slot);
  if (!raw) return undefined;
  try {
    const box = JSON.parse(raw) as { k: string; v: T };
    if (box.k !== key) return undefined;
    mem.set(id, box.v);
    return box.v;
  } catch {
    return undefined;
  }
}

/** keep: 앱을 닫았다 열어도 남긴다 (이번 주·이번 달처럼 처음에 보일 것만) */
export function putView<T>(slot: string, key: string, v: T, keep = false): void {
  if (!owner) return;
  mem.set(`${slot}:${key}`, v);
  if (!keep) return;
  try { localStorage.setItem(PREFIX + slot, JSON.stringify({ k: key, v })); } catch { /* 자리가 없으면 메모리에만 */ }
}
