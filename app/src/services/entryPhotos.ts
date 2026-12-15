// 기록 사진 저장 (v7). 대표 결정: 비공개 버킷 + 서명된 URL.
// - public/config.js에 Supabase 주소·공개용 키가 있으면(서버 연결, 2026-12-15) Storage 버킷 'entry-photos'에
//   **로그인한 사람의 토큰으로** 올린다. 버킷 규칙: 경로 첫 칸(방 id)이 내 방일 때만 보기·올리기·지우기.
// - 비어 있으면 이 브라우저(IndexedDB 'uriduri-entries')에 둔다. 화면은 차이를 모른다.
// 사진은 올리기 전에 photos.ts preparePhoto로 줄이고 다시 그려 위치 정보를 지운다.
import { accessToken, sb, supabaseKey, supabaseUrl, usingSupabase } from './sbClient';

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
async function sbSign(path: string): Promise<string> {
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrl(path, SIGN_SECONDS);
  if (error || !data) throw new Error('사진 주소 실패');
  return data.signedUrl;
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

// 서명 URL·blob URL은 잠깐 기억한다 (서명은 만료 10분 전까지)
const cache = new Map<string, { url: string; until: number; blob: boolean }>();
function forget(path: string) {
  const hit = cache.get(path);
  if (hit?.blob) URL.revokeObjectURL(hit.url);
  cache.delete(path);
}

export async function putEntryPhoto(path: string, blob: Blob, onProgress?: (pct: number) => void): Promise<void> {
  if (usingSupabase()) await sbPut(path, blob, onProgress);
  else await run('readwrite', (s) => s.put(blob, path));
  onProgress?.(100);
  forget(path);
}

export async function entryPhotoUrl(path: string): Promise<string> {
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  if (usingSupabase()) {
    const url = await sbSign(path);
    cache.set(path, { url, until: Date.now() + (SIGN_SECONDS - 600) * 1000, blob: false });
    return url;
  }
  const blob = await run<Blob | undefined>('readonly', (s) => s.get(path) as IDBRequest<Blob | undefined>);
  if (!blob) throw new Error('no_photo');
  const url = URL.createObjectURL(blob);
  cache.set(path, { url, until: Infinity, blob: true });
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
  [...cache.keys()].forEach(forget);
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(IDB);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
