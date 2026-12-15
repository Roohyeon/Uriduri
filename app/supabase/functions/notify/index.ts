// 우리두리 알림 보내기 (Supabase Edge Function "notify", prd 6-3-1, 2026-12-15)
// 앱이 저장을 마친 뒤 { kind, id }로 부른다. 정말 이 사람이 한 일인지 서버에서 다시 확인하고,
// 상대에게만 "닉네임 님이 기록을 올렸어요" 한 줄을 보낸다. 기록 제목·답글 내용은 넣지 않는다.
// 비밀 값은 Supabase > Edge Functions > Secrets에만: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
// SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY는 Supabase가 알아서 넣어 준다.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SITE = 'https://uriduri-gamma.vercel.app';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const TEXT = {
  entry: '기록을 올렸어요',
  heart: '하트를 눌렀어요',
  reply: '답글을 남겼어요',
  front_ask: '1면으로 하자고 해요',
  front_ok: '1면을 받아 줬어요',
  todo: '할 일을 적었어요',
  test: '', // 알림을 켜면 그 휴대폰으로 한 번 (내게만)
} as const;
type Kind = keyof typeof TEXT;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  const pub = Deno.env.get('VAPID_PUBLIC_KEY');
  const priv = Deno.env.get('VAPID_PRIVATE_KEY');
  if (!pub || !priv) return json({ error: 'not_ready' }, 500);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await admin.auth.getUser(token);
  const me = who.user?.id;
  if (!me) return json({ error: 'auth' }, 401);

  let kind: Kind, id: string;
  try {
    const b = await req.json();
    kind = b.kind;
    id = String(b.id ?? '');
  } catch {
    return json({ error: 'invalid' }, 400);
  }
  if (!(kind in TEXT) || (kind !== 'test' && !/^[0-9a-f-]{36}$/i.test(id))) return json({ error: 'invalid' }, 400);

  const { data: mem } = await admin.from('room_members').select('room_id').eq('user_id', me).maybeSingle();
  if (!mem && kind !== 'test') return json({ sent: 0 });
  const room = (mem?.room_id ?? '') as string;

  const others = async (): Promise<string[]> =>
    ((await admin.from('room_members').select('user_id').eq('room_id', room).neq('user_id', me)).data ?? []).map((r) => r.user_id as string);
  const entry = async (eid: string) =>
    (await admin.from('entries').select('id, author_id, date').eq('id', eid).eq('room_id', room).maybeSingle()).data as
      | { id: string; author_id: string; date: string }
      | null;

  // 정말 이 사람이 한 일인지 확인하고 받을 사람과 열 화면을 정한다
  let to: string[] = [];
  let path = '/';
  if (kind === 'test') {
    [to, path] = [[me], '/settings'];
  } else if (kind === 'entry') {
    const e = await entry(id);
    if (e && e.author_id === me) [to, path] = [await others(), `/diary/${e.date}`];
  } else if (kind === 'heart') {
    const e = await entry(id);
    const h = e && (await admin.from('hearts').select('entry_id').eq('entry_id', id).eq('user_id', me).maybeSingle()).data;
    if (e && h && e.author_id !== me) [to, path] = [[e.author_id], `/diary/${e.date}`]; // 내 기록에 받은 하트만
  } else if (kind === 'reply') {
    const r = (await admin.from('entry_replies').select('entry_id, author_id').eq('id', id).eq('room_id', room).maybeSingle()).data as
      | { entry_id: string; author_id: string }
      | null;
    const e = r && r.author_id === me ? await entry(r.entry_id) : null;
    if (e && e.author_id !== me) [to, path] = [[e.author_id], `/diary/${e.date}`]; // 내 기록에 받은 답글만
  } else if (kind === 'front_ask') {
    const p = (await admin.from('front_proposals').select('proposed_by').eq('entry_id', id).eq('room_id', room).maybeSingle()).data;
    const e = p && p.proposed_by === me ? await entry(id) : null;
    if (e) [to, path] = [await others(), `/diary/${e.date}`];
  } else if (kind === 'front_ok') {
    const f = (await admin.from('fronts').select('entry_id').eq('entry_id', id).eq('room_id', room).maybeSingle()).data;
    const e = f ? await entry(id) : null;
    if (e) [to, path] = [await others(), `/diary/${e.date}`];
  } else if (kind === 'todo') {
    const t = (await admin.from('todos').select('author_id').eq('id', id).eq('room_id', room).maybeSingle()).data;
    if (t && t.author_id === me) [to, path] = [await others(), '/calendar'];
  }
  if (!to.length) {
    console.log('notify skip', kind); // 보낼 사람이 없음(내 기록에 내가 한 일 등)
    return json({ sent: 0, reason: 'no_target' });
  }

  const nick = ((await admin.from('profiles').select('nickname').eq('id', me).maybeSingle()).data?.nickname as string | undefined) ?? '상대';
  const body = kind === 'test' ? '알림이 켜졌어요' : `${nick} 님이 ${TEXT[kind]}`;
  const payload = JSON.stringify({ title: '우리두리', body, url: path, tag: `${kind}-${id}` });

  const subs = (await admin.from('push_subscriptions').select('endpoint, p256dh, auth_key').in('user_id', to)).data ?? [];
  webpush.setVapidDetails(SITE, pub, priv);
  let sent = 0;
  const errors: string[] = [];
  if (!subs.length) console.log('notify no_subscription', kind); // 상대 휴대폰에서 알림을 아직 켜지 않음
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth_key } }, payload, { TTL: 60 * 60 * 24 });
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        const msg = `${code ?? ''} ${(e as { body?: string }).body ?? (e as Error).message ?? e}`.slice(0, 300);
        errors.push(msg);
        console.error('notify send fail', msg); // Supabase > Edge Functions > notify > Logs에서 본다
        // 휴대폰에서 알림을 끊었거나 앱을 지웠으면 주소를 치운다
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
      }
    }),
  );
  console.log('notify', kind, 'subs', subs.length, 'sent', sent);
  return json({ sent, subs: subs.length, errors });
});
