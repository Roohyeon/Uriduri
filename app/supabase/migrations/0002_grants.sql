-- 우리두리 v7 · 로그인한 사람(authenticated)에게 표 권한 주기
-- 이 프로젝트는 새 표에 권한을 자동으로 주지 않아서, 필요한 것만 직접 준다.
-- 어떤 행을 볼 수 있는지는 0001의 RLS 규칙이 그대로 정한다.

grant select, insert on public.profiles to authenticated;
grant select on public.rooms to authenticated;
grant select on public.room_members to authenticated;
grant select on public.invites to authenticated;
grant select, insert, delete on public.entries to authenticated;
grant select, insert, delete on public.hearts to authenticated;
grant select, insert, delete on public.entry_replies to authenticated;
grant select on public.front_proposals to authenticated;
grant select on public.fronts to authenticated;
grant select, insert, delete on public.todos to authenticated;
