// 기록 사진 저장 (v7). 대표 결정: 비공개 버킷 + 서명된 URL.
// - public/config.js에 Supabase 주소·공개용 키가 있으면(서버 연결, 2026-12-15) Storage 버킷 'entry-photos'에
//   **로그인한 사람의 토큰으로** 올린다. 버킷 규칙: 경로 첫 칸(방 id)이 내 방일 때만 보기·올리기·지우기.
// - 비어 있으면 이 브라우저(IndexedDB 'uriduri-entries')에 둔다. 화면은 차이를 모른다.
// 사진은 올리기 전에 photos.ts preparePhoto로 줄이고 다시 그려 위치 정보를 지운다.
import { accessToken, sb, supabaseKey, supabaseUrl, usingSupabase } from './sbClient';
import { peekView, putView } from './viewCache';

export { usingSupabase };
export const BUCKET = 'entry-photos';
const SIGN_SECONDS = 60 * 60;

// ───────── Supabase Storage ─────────
const enc = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/** supabase-js는 올리는 진행을 알려 주지 않아서 XMLHttpRequest로 올린다 (진행 0~100) */
async function sbPut(path: string, blob: Blob, onProgress?: (pct: number) => void): Promise<void> {
  const token = await accessToken();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${supabaseUrl()}/storage/v1/object/${BUCKET}/${enc(path)}`);
    const h: Record<string, string> = { apikey: supabaseKey(), Authorization: `Bearer ${token}`, 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'true' };
    Object.entries(h).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`사진 올리기 실패 ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('사진 올리기 실패'));
    xhr.send(blob);
  });
}
/** 한꺼번에 부른 사진 주소는 한 번에 묻는다 (캘린더는 한 달 치를 한 장씩 물어 느렸다, 2026-12-16) */
type Waiter = { ok: (url: string) => void; no: (e: Error) => void };
let queue: Map<string, Waiter[]> | null = null;
function sbSign(path: string): Promise<string> {
  return new Promise((ok, no) => {
    if (!queue) {
      queue = new Map();
      setTimeout(() => void signAll(), 0);
    }
    queue.set(path, [...(queue.get(path) ?? []), { ok, no }]);
  });
}
async function signAll(): Promise<void> {
  const asked = queue!;
  queue = null;
  const got = new Map<string, string>();
  try {
    const { data } = await sb().storage.from(BUCKET).createSignedUrls([...asked.keys()], SIGN_SECONDS);
    for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) got.set(d.path, d.signedUrl);
  } catch { /* 아래에서 모두 실패로 */ }
  for (const [path, list] of asked) {
    const url = got.get(path);
    list.forEach((w) => (url ? w.ok(url) : w.no(new Error('사진 주소 실패'))));
  }
}
/** 사진 여러 장 지우기 (방 지우기·탈퇴). 실패하면 던진다 — 방은 남겨 두고 다시 하게 */
export async function removeEntryPhotos(paths: string[]): Promise<void> {
  paths.forEach(forget);
  if (!usingSupabase()) {
    for (const p of paths) await run('readwrite', (s) => s.delete(p)).catch(() => {});
    return;
  }
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await sb().storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw new Error('사진 지우기 실패');
  }
}

// ───────── 이 브라우저 (IndexedDB) ─────────
const IDB = 'uriduri-entries';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction('photos', mode).objectStore('photos'));
    req.onsuccess = () => {
      resolve(req.result);
      db.close();
    };
    req.onerror = () => {
      reject(req.error);
      db.close();
    };
  });
}

// 서명 URL·blob URL은 잠깐 기억한다 (서명은 만료 10분 전까지). 사진을 바꾸면 주소도 새로 받게 고친 시각(version)까지 함께 본다.
// 서명 URL은 앱을 다시 열어도 쓰게 이 기기에도 둔다 (같은 주소여야 휴대폰이 받아 둔 사진을 다시 쓴다)
type Hit = { url: string; until: number; blob: boolean };
const cache = new Map<string, Hit>();
const keyOf = (path: string, version: number) => `${path}@${version}`;
const kept = () => peekView<Record<string, Hit>>('photos') ?? {};
function forget(path: string) {
  for (const [k, hit] of cache) {
    if (!k.startsWith(`${path}@`)) continue;
    if (hit.blob) URL.revokeObjectURL(hit.url);
    cache.delete(k);
  }
  putView('photos', '', Object.fromEntries(Object.entries(kept()).filter(([k]) => !k.startsWith(`${path}@`))), true);
}
/** 이미 아는 주소면 바로 (없으면 undefined) — 화면을 옮겨도 사진이 깜빡이지 않게 */
export function peekEntryPhotoUrl(path: string, version = 0): string | undefined {
  const hit = cache.get(keyOf(path, version)) ?? kept()[keyOf(path, version)];
  return hit && hit.until > Date.now() ? hit.url : undefined;
}

export async function putEntryPhoto(path: string, blob: Blob, onProgress?: (pct: number) => void): Promise<void> {
  if (usingSupabase()) await sbPut(path, blob, onProgress);
  else await run('readwrite', (s) => s.put(blob, path));
  onProgress?.(100);
  forget(path);
}

export async function entryPhotoUrl(path: string, version = 0): Promise<string> {
  const known = peekEntryPhotoUrl(path, version);
  if (known) return known;
  if (usingSupabase()) {
    const url = await sbSign(path);
    const hit: Hit = { url, until: Date.now() + (SIGN_SECONDS - 600) * 1000, blob: false };
    cache.set(keyOf(path, version), hit);
    putView('photos', '', { ...Object.fromEntries(Object.entries(kept()).filter(([, h]) => h.until > Date.now())), [keyOf(path, version)]: hit }, true);
    return url;
  }
  const blob = await run<Blob | undefined>('readonly', (s) => s.get(path) as IDBRequest<Blob | undefined>);
  if (!blob) throw new Error('no_photo');
  const url = URL.createObjectURL(blob);
  cache.set(keyOf(path, version), { url, until: Infinity, blob: true });
  return url;
}

export async function removeEntryPhoto(path: string): Promise<void> {
  forget(path);
  if (usingSupabase()) {
    const { error } = await sb().storage.from(BUCKET).remove([path]);
    if (error) throw new Error('사진 지우기 실패');
  } else await run('readwrite', (s) => s.delete(path)).catch(() => {});
}

/** 이 브라우저의 기록 사진을 전부 지운다 (개발용 초기화) */
export function clearEntryPhotos(): Promise<void> {
  [...cache.keys()].forEach((k) => forget(k.slice(0, k.lastIndexOf('@'))));
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(IDB);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
