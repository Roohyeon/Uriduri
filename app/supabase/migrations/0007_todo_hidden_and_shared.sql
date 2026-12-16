-- 우리두리 v7: 공통과 상대에게 숨기기를 함께 켤 수 있게 (2026-12-16 대표 결정, prd 6-3)
-- 함께 켜면 숨기기가 이긴다: 상대는 읽기도 고치기도 지우기도 못 한다. 숨기기만 풀면 공통 일정이 된다.

alter table public.todos drop constraint if exists todos_hidden_not_shared;

drop policy if exists "할 일 고치기" on public.todos;
create policy "할 일 고치기" on public.todos for update to authenticated
  using (room_id = public.my_room_id() and (author_id = auth.uid() or (shared and not hidden)))
  with check (room_id = public.my_room_id() and (author_id = auth.uid() or (shared and not hidden)));

drop policy if exists "할 일 지우기" on public.todos;
create policy "할 일 지우기" on public.todos for delete to authenticated
  using (room_id = public.my_room_id() and (author_id = auth.uid() or (shared and not hidden)));
