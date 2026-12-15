-- 우리두리 v7: 알림 (2026-12-15 대표 결정, prd 6-3-1)
-- 휴대폰마다 알림 받는 주소 하나. 앱은 save_push·drop_push로만 적고 지운다(표를 직접 읽지 못한다).
-- 알림을 보내는 서버 함수(notify)는 서버 전용 열쇠로 읽는다.

create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth_key text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

-- 같은 휴대폰에서 다른 계정으로 바꿔 로그인해도 주소는 지금 사람 것으로
create or replace function public.save_push(endpoint text, p256dh text, auth_key text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.need_user();
begin
  if char_length(save_push.endpoint) > 1000 or char_length(save_push.p256dh) > 200 or char_length(save_push.auth_key) > 100 then
    raise exception 'invalid';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth_key)
  values (save_push.endpoint, me, save_push.p256dh, save_push.auth_key)
  on conflict on constraint push_subscriptions_pkey
  do update set user_id = me, p256dh = excluded.p256dh, auth_key = excluded.auth_key, created_at = now();
end $$;

create or replace function public.drop_push(endpoint text) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  delete from public.push_subscriptions ps where ps.endpoint = drop_push.endpoint and ps.user_id = public.need_user();
end $$;

revoke all on function public.save_push(text, text, text) from public, anon;
revoke all on function public.drop_push(text) from public, anon;
grant execute on function public.save_push(text, text, text) to authenticated;
grant execute on function public.drop_push(text) to authenticated;
