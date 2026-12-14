// 기록 사진 저장 (v7). 대표 결정: 사진만 지금 Supabase Storage — 비공개 버킷 + 서명된 URL.
// - public/config.js에 SUPABASE_URL·SUPABASE_ANON_KEY가 있으면 Supabase Storage 버킷 'entry-photos'에 올린다.
// - 아직 비어 있으면(지금 상태) 이 브라우저(IndexedDB 'uriduri-entries')에 둔다. 화면은 차이를 모른다.
// 사진은 올리기 전에 photos.ts preparePhoto로 줄이고 다시 그려 위치 정보를 지운다.

type Config = { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string };
const cfg = (): Config => ((globalThis as unknown as { APP_CONFIG?: Config }).APP_CONFIG ?? {});
export const BUCKET = 'entry-photos';
const SIGN_SECONDS = 60 * 60;

export function usingSupabase(): boolean {
  const c = cfg();
  return !!(c.SUPABASE_URL && c.SUPABASE_ANON_KEY);
}

// ───────── Supabase Storage (REST) ─────────
// 로그인은 아직 기기 안 흉내라 사용자 토큰이 없다. 공개용 키로 부르므로 버킷 정책이 이 키를 허락해야 한다.
// 서버(DB)로 옮길 때 로그인 토큰으로 바꾼다.
function headers(extra: Record<string, string> = {}): Record<string, string> {
  const key = cfg().SUPABASE_ANON_KEY!;
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
}
const base = () => `${cfg().SUPABASE_URL!.replace(/\/+$/, '')}/storage/v1`;
const enc = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/** fetch는 올리는 진행을 알려 주지 않아서 XMLHttpRequest로 올린다 (진행 0~100) */
function sbPut(path: string, blob: Blob, onProgress?: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base()}/object/${BUCKET}/${enc(path)}`);
    Object.entries(headers({ 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'true' })).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`사진 올리기 실패 ${xhr.status}`)));
    xhr.onerror = () => reject(new Error('사진 올리기 실패'));
    xhr.send(blob);
  });
}
async function sbSign(path: string): Promise<string> {
  const res = await fetch(`${base()}/object/sign/${BUCKET}/${enc(path)}`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ expiresIn: SIGN_SECONDS }),
  });
  if (!res.ok) throw new Error(`사진 주소 실패 ${res.status}`);
  const { signedURL } = (await res.json()) as { signedURL: string };
  return `${base()}${signedURL.startsWith('/') ? '' : '/'}${signedURL}`;
}
async function sbRemove(path: string): Promise<void> {
  await fetch(`${base()}/object/${BUCKET}`, {
    method: 'DELETE',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefixes: [path] }),
  });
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
  if (usingSupabase()) await sbRemove(path).catch(() => {});
  else await run('readwrite', (s) => s.delete(path)).catch(() => {});
}

/** 이 브라우저의 기록 사진을 전부 지운다 (개발용 초기화) */
export function clearEntryPhotos(): Promise<void> {
  [...cache.keys()].forEach(forget);
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(IDB);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}
