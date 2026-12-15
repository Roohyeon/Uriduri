-- 우리두리 v7 서버 (2026-12-15) — 설계: dev/uriduri/04-server.md
-- Supabase > SQL Editor에 이 파일 전체를 붙여 넣고 [Run]. 처음 한 번만 실행한다.
-- 비밀 키 없이 동작한다: 막아야 할 것은 모두 아래 RLS 규칙과 함수가 막는다.

-- ───────── 표 ─────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 10),
  gender text check (gender in ('female', 'male')),
  room_deleted_notice boolean not null default false,
  force_logout_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null,
  anniversary date not null,
  created_at timestamptz not null default now()
);

create table public.room_members (
  user_id uuid primary key references auth.users (id) on delete cascade, -- 한 사람은 방 하나만
  room_id uuid not null references public.rooms (id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index on public.room_members (room_id);

create table public.invites (
  token text primary key check (token ~ '^[A-Za-z0-9]{8}$'),
  room_id uuid not null references public.rooms (id) on delete cascade,
  created_at timestamptz not null default now(),
  used_by uuid,
  revoked_at timestamptz
);
create index on public.invites (room_id);

create table public.entries (
  id uuid primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  title text not null check (char_length(btrim(title)) between 1 and 50 and title !~ '[\r\n]'),
  body text check (body is null or char_length(body) <= 2000),
  photo_path text not null,
  photo_w int not null,
  photo_h int not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, room_id),
  check (photo_path = room_id::text || '/' || id::text || '.jpg')
);
create index on public.entries (room_id, date);

create table public.hearts (
  entry_id uuid not null,
  room_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (entry_id, user_id),
  foreign key (entry_id, room_id) references public.entries (id, room_id) on delete cascade
);
create index on public.hearts (room_id);

create table public.entry_replies (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null,
  room_id uuid not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 100 and text !~ '[\r\n]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  foreign key (entry_id, room_id) references public.entries (id, room_id) on delete cascade
);
create index on public.entry_replies (room_id);

create table public.front_proposals (
  entry_id uuid primary key,
  room_id uuid not null,
  proposed_by uuid not null,
  week date not null check (extract(isodow from week) = 1),
  created_at timestamptz not null default now(),
  foreign key (entry_id, room_id) references public.entries (id, room_id) on delete cascade
);
create index on public.front_proposals (room_id);

create table public.fronts (
  room_id uuid not null,
  week date not null check (extract(isodow from week) = 1),
  entry_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (room_id, week),
  foreign key (entry_id, room_id) references public.entries (id, room_id) on delete cascade
);

create table public.todos (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 30),
  date date not null,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.todos (room_id);

-- ───────── 도우미 ─────────

-- 지금 로그인한 사람의 방 (RLS 규칙 안에서 쓴다)
create or replace function public.my_room_id() returns uuid
language sql stable security definer set search_path = public as $$
  select room_id from public.room_members where user_id = auth.uid()
$$;

create or replace function public.need_user() returns uuid
language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  return auth.uid();
end $$;

-- 초대 링크 끝 8자 (lib/invite.ts와 같은 글자: 헷갈리는 0·O·1·l·I 없음)
create or replace function public.new_token() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  res text := '';
  b int;
  bytes bytea;
begin
  while char_length(res) < 8 loop
    bytes := gen_random_bytes(16);
    for i in 0..15 loop
      b := get_byte(bytes, i);
      if b < 224 then res := res || substr(chars, (b % 56) + 1, 1); end if; -- 224 = 256 - 256 % 56
      exit when char_length(res) = 8;
    end loop;
  end loop;
  return res;
end $$;

-- 링크를 만들어 넣고 {token, expiresAt(밀리초)}를 돌려준다. 전 링크는 무효
create or replace function public.make_invite(rid uuid) returns json
language plpgsql volatile security definer set search_path = public as $$
declare t text; made timestamptz;
begin
  update public.invites set revoked_at = now() where room_id = rid and used_by is null and revoked_at is null;
  loop
    t := public.new_token();
    exit when not exists (select 1 from public.invites where token = t);
  end loop;
  insert into public.invites (token, room_id) values (t, rid) returning created_at into made;
  return json_build_object('token', t, 'expiresAt', floor(extract(epoch from made + interval '24 hours') * 1000));
end $$;

-- 링크 상태 (lib/invite.ts inviteStatus와 같은 순서)
create or replace function public.invite_status(inv public.invites, my_room uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if inv.token is null then return 'not_found'; end if;
  if my_room = inv.room_id then return 'member'; end if;
  if my_room is not null then return 'other_room'; end if;
  if (select count(*) from public.room_members where room_id = inv.room_id) >= 2 then return 'full'; end if;
  if inv.used_by is not null then return 'used'; end if;
  if inv.revoked_at is not null then return 'expired'; end if;
  if now() - inv.created_at >= interval '24 hours' then return 'expired'; end if;
  return 'ok';
end $$;

-- ───────── 방·초대 함수 ─────────

create or replace function public.get_my_room() returns json
language plpgsql stable security definer set search_path = public as $$
declare rid uuid := public.my_room_id(); r public.rooms;
begin
  perform public.need_user();
  if rid is null then return null; end if;
  select * into r from public.rooms where id = rid;
  return json_build_object(
    'id', r.id,
    'createdBy', r.created_by,
    'anniversary', r.anniversary,
    'joinNoticeSeen', true,
    'createdAt', floor(extract(epoch from r.created_at) * 1000),
    'members', coalesce((
      select json_agg(json_build_object('id', m.user_id, 'nickname', coalesce(p.nickname, ''), 'gender', p.gender) order by m.joined_at)
      from public.room_members m left join public.profiles p on p.id = m.user_id
      where m.room_id = rid), '[]'::json)
  );
end $$;

create or replace function public.create_room(anniversary date) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.need_user(); rid uuid;
begin
  if public.my_room_id() is not null then raise exception 'has_room'; end if;
  insert into public.rooms (created_by, anniversary) values (me, create_room.anniversary) returning id into rid;
  insert into public.room_members (user_id, room_id) values (me, rid);
  return public.make_invite(rid);
end $$;

create or replace function public.new_invite() returns json
language plpgsql volatile security definer set search_path = public as $$
declare rid uuid := public.my_room_id();
begin
  perform public.need_user();
  if rid is null then raise exception 'no_room'; end if;
  if (select count(*) from public.room_members where room_id = rid) >= 2 then raise exception 'full'; end if;
  return public.make_invite(rid);
end $$;

-- 방 밖 사람도 부른다. 상태·방 만든 사람 닉네임만 돌려준다
create or replace function public.peek_invite(token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := public.need_user();
  inv public.invites;
  mine uuid := public.my_room_id();
  st text;
  res jsonb;
begin
  select * into inv from public.invites i where i.token = peek_invite.token;
  st := public.invite_status(inv, mine);
  res := jsonb_build_object('status', st);
  if inv.token is not null then
    res := res || jsonb_build_object('creatorNickname',
      (select p.nickname from public.rooms r join public.profiles p on p.id = r.created_by where r.id = inv.room_id));
  end if;
  if st = 'other_room' then
    res := res || jsonb_build_object(
      'ifFree', public.invite_status(inv, null),
      'alone', (select count(*) from public.room_members where room_id = mine) = 1);
  end if;
  return res::json;
end $$;

create or replace function public.accept_invite(token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.need_user(); inv public.invites; res json;
begin
  select * into inv from public.invites i where i.token = accept_invite.token;
  if inv.token is not null then
    perform 1 from public.rooms where id = inv.room_id for update; -- 동시에 둘이 눌러도 한 명만
    select * into inv from public.invites i where i.token = accept_invite.token for update;
  end if;
  res := public.peek_invite(token);
  if res->>'status' <> 'ok' then return res; end if;
  update public.invites set used_by = me where invites.token = inv.token;
  insert into public.room_members (user_id, room_id) values (me, inv.room_id);
  return res;
end $$;

-- 나 혼자인 내 방을 지우고 링크 방으로 (사진은 앱이 먼저 지운다)
create or replace function public.switch_room_by_invite(token text) returns json
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.need_user(); res json; mine uuid := public.my_room_id();
begin
  res := public.peek_invite(token);
  if res->>'status' <> 'other_room' or res->>'ifFree' <> 'ok' or (res->>'alone')::boolean is not true then
    return res;
  end if;
  delete from public.rooms where id = mine; -- 기록·할 일·초대 같이 (cascade)
  return public.accept_invite(token);
end $$;

-- 방 지우기: 상대에게 표시하고 로그인을 끊게 한 뒤 방을 지운다 (사진은 앱이 먼저 지운다)
create or replace function public.delete_room(confirm text) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.need_user(); rid uuid := public.my_room_id();
begin
  if confirm is distinct from '삭제' then raise exception 'invalid'; end if;
  if rid is null then raise exception 'no_room'; end if;
  update public.profiles set room_deleted_notice = true, force_logout_at = now()
    where id in (select user_id from public.room_members where room_id = rid and user_id <> me);
  delete from public.rooms where id = rid;
end $$;

-- 탈퇴: 내 로그인 계정을 지운다 (방은 앱이 먼저 delete_room으로 지운다)
create or replace function public.delete_me() returns void
language plpgsql volatile security definer set search_path = public, auth as $$
declare me uuid := public.need_user();
begin
  if public.my_room_id() is not null then raise exception 'has_room'; end if;
  delete from auth.users where id = me;
end $$;

-- ───────── 1면 함수 ─────────

create or replace function public.propose_front(entry_id uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare me uuid := public.need_user(); e public.entries; wk date;
begin
  select * into e from public.entries where id = propose_front.entry_id and room_id = public.my_room_id();
  if e.id is null then raise exception 'forbidden'; end if;
  wk := e.date - (extract(isodow from e.date)::int - 1);
  if exists (select 1 from public.fronts f where f.room_id = e.room_id and f.week = wk and f.entry_id = e.id) then return; end if;
  insert into public.front_proposals (entry_id, room_id, proposed_by, week)
    values (e.id, e.room_id, me, wk) on conflict (entry_id) do nothing;
end $$;

create or replace function public.answer_front(entry_id uuid, yes boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.need_user(); p public.front_proposals;
begin
  select * into p from public.front_proposals fp
    where fp.entry_id = answer_front.entry_id and fp.room_id = public.my_room_id() for update;
  if p.entry_id is null then raise exception 'not_found'; end if;
  if p.proposed_by = me then raise exception 'own_proposal'; end if;
  delete from public.front_proposals fp where fp.entry_id = p.entry_id;
  if yes then
    insert into public.fronts (room_id, week, entry_id) values (p.room_id, p.week, p.entry_id)
      on conflict (room_id, week) do update set entry_id = excluded.entry_id, created_at = now();
  end if;
end $$;

-- 도우미 함수는 바깥에서 직접 부르지 못하게
revoke execute on function public.make_invite(uuid), public.invite_status(public.invites, uuid), public.new_token() from public, anon, authenticated;
revoke execute on all functions in schema public from anon;

-- ───────── 보안 규칙 (RLS) ─────────

alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.invites enable row level security;
alter table public.entries enable row level security;
alter table public.hearts enable row level security;
alter table public.entry_replies enable row level security;
alter table public.front_proposals enable row level security;
alter table public.fronts enable row level security;
alter table public.todos enable row level security;

-- 로그인 안 한 사람(anon)은 표를 하나도 못 만진다
revoke all on all tables in schema public from anon;
-- 로그인한 사람도 고칠 수 있는 칸만 고친다
revoke update on all tables in schema public from authenticated;
grant update (nickname, gender, room_deleted_notice) on public.profiles to authenticated;
grant update (anniversary) on public.rooms to authenticated;
grant update (title, body, photo_w, photo_h, updated_at) on public.entries to authenticated;
grant update (text, updated_at) on public.entry_replies to authenticated;
grant update (text, date, done, done_at) on public.todos to authenticated;

-- 사람: 내 행만 (상대 닉네임·성별은 get_my_room이 건넨다)
create policy "내 프로필 읽기" on public.profiles for select to authenticated using (id = auth.uid());
create policy "내 프로필 만들기" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "내 프로필 고치기" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- 방·멤버·초대: 우리 방 읽기만. 만들고 지우는 건 함수로
create policy "우리 방" on public.rooms for select to authenticated using (id = public.my_room_id());
create policy "사귄 날 고치기" on public.rooms for update to authenticated using (id = public.my_room_id()) with check (id = public.my_room_id());
create policy "우리 방 사람" on public.room_members for select to authenticated using (room_id = public.my_room_id());
create policy "우리 방 초대" on public.invites for select to authenticated using (room_id = public.my_room_id());

-- 기록: 우리 방 읽기, 쓴 사람만 고치기·지우기
create policy "기록 읽기" on public.entries for select to authenticated using (room_id = public.my_room_id());
create policy "기록 쓰기" on public.entries for insert to authenticated with check (room_id = public.my_room_id() and author_id = auth.uid());
create policy "내 기록 고치기" on public.entries for update to authenticated
  using (room_id = public.my_room_id() and author_id = auth.uid()) with check (room_id = public.my_room_id() and author_id = auth.uid());
create policy "내 기록 지우기" on public.entries for delete to authenticated using (room_id = public.my_room_id() and author_id = auth.uid());

-- 하트: 우리 방 읽기, 내 하트만 켜고 끄기
create policy "하트 읽기" on public.hearts for select to authenticated using (room_id = public.my_room_id());
create policy "하트 켜기" on public.hearts for insert to authenticated with check (room_id = public.my_room_id() and user_id = auth.uid());
create policy "내 하트 끄기" on public.hearts for delete to authenticated using (room_id = public.my_room_id() and user_id = auth.uid());

-- 답글: 우리 방 읽기, 내 답글만 고치기·지우기
create policy "답글 읽기" on public.entry_replies for select to authenticated using (room_id = public.my_room_id());
create policy "답글 쓰기" on public.entry_replies for insert to authenticated with check (room_id = public.my_room_id() and author_id = auth.uid());
create policy "내 답글 고치기" on public.entry_replies for update to authenticated
  using (room_id = public.my_room_id() and author_id = auth.uid()) with check (room_id = public.my_room_id() and author_id = auth.uid());
create policy "내 답글 지우기" on public.entry_replies for delete to authenticated using (room_id = public.my_room_id() and author_id = auth.uid());

-- 1면: 읽기만 (제안·답은 함수로)
create policy "1면 제안 읽기" on public.front_proposals for select to authenticated using (room_id = public.my_room_id());
create policy "1면 읽기" on public.fronts for select to authenticated using (room_id = public.my_room_id());

-- 할 일: 우리 방 읽기, 적은 사람만 고치기·지우기
create policy "할 일 읽기" on public.todos for select to authenticated using (room_id = public.my_room_id());
create policy "할 일 쓰기" on public.todos for insert to authenticated with check (room_id = public.my_room_id() and author_id = auth.uid());
create policy "내 할 일 고치기" on public.todos for update to authenticated
  using (room_id = public.my_room_id() and author_id = auth.uid()) with check (room_id = public.my_room_id() and author_id = auth.uid());
create policy "내 할 일 지우기" on public.todos for delete to authenticated using (room_id = public.my_room_id() and author_id = auth.uid());

-- ───────── 사진 저장소 (비공개 버킷) ─────────
-- 경로: {방 id}/{기록 id}.jpg — 그 방 사람만 보고·올리고·지운다 (지우기는 방 지우기 때문에 두 사람 모두, 2026-12-15 대표 결정)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entry-photos', 'entry-photos', false, 10485760, array['image/jpeg'])
on conflict (id) do nothing;

create policy "우리 방 사진 보기" on storage.objects for select to authenticated
  using (bucket_id = 'entry-photos' and (storage.foldername(name))[1] = public.my_room_id()::text);
create policy "우리 방 사진 올리기" on storage.objects for insert to authenticated
  with check (bucket_id = 'entry-photos' and (storage.foldername(name))[1] = public.my_room_id()::text);
create policy "우리 방 사진 바꾸기" on storage.objects for update to authenticated
  using (bucket_id = 'entry-photos' and (storage.foldername(name))[1] = public.my_room_id()::text)
  with check (bucket_id = 'entry-photos' and (storage.foldername(name))[1] = public.my_room_id()::text);
create policy "우리 방 사진 지우기" on storage.objects for delete to authenticated
  using (bucket_id = 'entry-photos' and (storage.foldername(name))[1] = public.my_room_id()::text);

-- ───────── 상대 화면에 바로 보이기 (Realtime) ─────────

alter publication supabase_realtime add table
  public.rooms, public.room_members, public.entries, public.hearts, public.entry_replies,
  public.front_proposals, public.fronts, public.todos, public.profiles;
