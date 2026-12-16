-- 우리두리 v7: 알림 함수(notify)가 쓰는 서버 전용 역할(service_role)에 표 권한 주기 (2026-12-16)
-- 이 프로젝트는 새 표에 권한을 자동으로 주지 않는다(0002와 같은 까닭). 읽기만, 알림 주소는 지우기까지.
-- 마지막 표: 고치기 전 권한(before_ok), 지금 권한(after_ok), 알림을 켠 휴대폰 수(phones)

create temp table if not exists notify_before as
  select has_table_privilege('service_role', 'public.room_members', 'select')
     and has_table_privilege('service_role', 'public.push_subscriptions', 'select') as ok;

grant select on public.room_members, public.entries, public.hearts, public.entry_replies,
  public.front_proposals, public.fronts, public.todos, public.profiles to service_role;
grant select, delete on public.push_subscriptions to service_role;

select
  (select ok from notify_before) as before_ok,
  has_table_privilege('service_role', 'public.room_members', 'select')
    and has_table_privilege('service_role', 'public.push_subscriptions', 'select') as after_ok,
  (select count(*) from public.push_subscriptions) as phones;
