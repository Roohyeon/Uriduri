// 알림 (prd 6-3-1, 2026-12-15 대표 결정): 앱이 꺼져 있어도 휴대폰 알림. 상대가 한 일만 온다.
// 켜기: 휴대폰 허락 → 이 휴대폰의 받는 주소를 서버(push_subscriptions, save_push)에 적는다.
// 보내기: 기록·하트·답글·1면·할 일을 저장한 뒤 서버 함수 notify를 부른다. 누구에게 무엇을 보낼지는 서버가 정한다.
import { sb, usingSupabase, vapidPublicKey } from './sbClient';

export type PushKind = 'entry' | 'heart' | 'reply' | 'front_ask' | 'front_ok' | 'todo' | 'test';

/** ok: 켤 수 있음 · needInstall: 아이폰인데 홈 화면 앱으로 열지 않음 · no: 이 브라우저는 안 됨(또는 서버 준비 전) */
export type PushSupport = 'ok' | 'needInstall' | 'no';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (!usingSupabase() || !vapidPublicKey()) return 'no';
  if (isIos() && !standalone()) return 'needInstall';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'no';
  return 'ok';
}

async function registration(): Promise<ServiceWorkerRegistration> {
  return (await navigator.serviceWorker.getRegistration('/')) ?? (await navigator.serviceWorker.register('/sw.js'));
}

/** 이 휴대폰에서 알림이 켜져 있는지 */
export async function pushOn(): Promise<boolean> {
  if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration('/');
  return !!(await reg?.pushManager.getSubscription());
}

function keyBytes(b64url: string): Uint8Array {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** 켜기. 'denied'면 휴대폰 설정에서 막혀 있다 */
export async function enablePush(): Promise<'on' | 'denied'> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidPublicKey()) });
  const j = sub.toJSON();
  const { error } = await sb().rpc('save_push', { endpoint: sub.endpoint, p256dh: j.keys?.p256dh ?? '', auth_key: j.keys?.auth ?? '' });
  if (error) throw error;
  notifyPartner('test', ''); // 켜면 이 휴대폰으로 '알림이 켜졌어요' 한 번 (2026-12-15 대표 결정)
  return 'on';
}

/** 끄기 (로그아웃할 때도). 서버에서 지우고 휴대폰 쪽도 끊는다 */
export async function disablePush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  if (usingSupabase()) await sb().rpc('drop_push', { endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** 상대에게 알림 보내기 부탁. 실패해도 저장은 그대로라 조용히 넘긴다 */
export function notifyPartner(kind: PushKind, id: string): void {
  if (!usingSupabase()) return;
  void sb()
    .functions.invoke('notify', { body: { kind, id } })
    .catch(() => {});
}
