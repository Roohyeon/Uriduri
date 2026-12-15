// Supabase 연결 하나 (서버 연결, 2026-12-15 — dev/uriduri/04-server.md).
// public/config.js에 주소·공개용 키가 있을 때만 만든다. 비어 있으면 앱은 기기 안(local) 구현을 쓴다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type Config = { SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string; VAPID_PUBLIC_KEY?: string };
const cfg = (): Config => ((globalThis as unknown as { APP_CONFIG?: Config }).APP_CONFIG ?? {});

export function usingSupabase(): boolean {
  const c = cfg();
  return !!(c.SUPABASE_URL && c.SUPABASE_ANON_KEY);
}

export const supabaseUrl = () => cfg().SUPABASE_URL!.replace(/\/+(rest\/v1\/?)?$/, '');
export const supabaseKey = () => cfg().SUPABASE_ANON_KEY!;
/** 알림용 공개 키 (prd 6-3-1). 비밀 쪽은 Supabase 관리 화면에만 */
export const vapidPublicKey = () => cfg().VAPID_PUBLIC_KEY?.trim() || '';

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(supabaseUrl(), supabaseKey(), {
      // 카카오·구글 화면에 다녀오면 주소의 ?code=로 로그인을 마친다. 로그인은 이 기기에 남고 자동으로 갱신된다
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
    });
  }
  return client;
}

/** 지금 로그인 토큰 (사진 올리기용). 없으면 오류 */
export async function accessToken(): Promise<string> {
  const { data } = await sb().auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error('auth');
  return t;
}
