-- 우리두리 v7: 할 일에 끝나는 날(연속 일정)과 공통 (2026-12-15 대표 결정, prd 6-3)
-- 공통 할 일은 둘 다 체크·고치기·지우기. 공통 켜고 끄기는 적은 사람만(상대가 끄면 규칙에 걸린다).

alter table public.todos add column if not exists end_date date;
alter table public.todos add column if not exists shared boolean not null default false;
alter table public.todos drop constraint if exists todos_end_after_start;
alter table public.todos add constraint todos_end_after_start check (end_date is null or end_date > date);

grant update (end_date, shared) on public.todos to authenticated;

drop policy if exists "내 할 일 고치기" on public.todos;
drop policy if exists "할 일 고치기" on public.todos;
create policy "할 일 고치기" on public.todos for update to authenticated
  using (room_id = public.my_room_id() and (author_id = auth.uid() or shared))
  with check (room_id = public.my_room_id() and (author_id = auth.uid() or shared));

drop policy if exists "내 할 일 지우기" on public.todos;
drop policy if exists "할 일 지우기" on public.todos;
create policy "할 일 지우기" on public.todos for delete to authenticated
  using (room_id = public.my_room_id() and (author_id = auth.uid() or shared));
