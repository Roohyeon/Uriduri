-- 우리두리 v7: 할 일에 시간(종일 아님)과 상대에게 숨기기 (2026-12-16 대표 결정, prd 6-3)
-- start_time·end_time이 비어 있으면 종일. hidden이면 적은 사람만 읽을 수 있다(서버 규칙이 막는다). 공통이면서 숨김은 안 된다.

alter table public.todos add column if not exists start_time time;
alter table public.todos add column if not exists end_time time;
alter table public.todos add column if not exists hidden boolean not null default false;

alter table public.todos drop constraint if exists todos_time_pair;
alter table public.todos add constraint todos_time_pair check (
  (start_time is null) = (end_time is null)
  and (start_time is null or end_date is not null or end_time >= start_time)
);
alter table public.todos drop constraint if exists todos_hidden_not_shared;
alter table public.todos add constraint todos_hidden_not_shared check (not (hidden and shared));

grant update (start_time, end_time, hidden) on public.todos to authenticated;

drop policy if exists "할 일 읽기" on public.todos;
create policy "할 일 읽기" on public.todos for select to authenticated
  using (room_id = public.my_room_id() and (author_id = auth.uid() or not hidden));
