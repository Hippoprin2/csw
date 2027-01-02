-- 방 바꾸기 (MONETIZATION 5-3장, 2027-01-02 대표 결정: 바닷가 방부터). 그림은 앱에 들어 있고, 서버는 '어느 방을 쓰는지'와 권한만 봄
-- 규칙: 처음 방은 누구나 언제든 / 다른 방은 구독 중에만 새로 고름 / 구독이 끝나도 쓰던 방은 그대로,
--       처음 방으로 바꿨다가도 마지막에 쓰던 방 하나로는 돌아올 수 있음 (잃는 장치 없음)
alter table public.profiles add column if not exists room_theme text not null default 'basic'; -- 지금 방
alter table public.profiles add column if not exists room_kept text;                           -- 구독 중 마지막으로 고른 방 (구독이 끝나도 남음)
-- 앱은 profiles에서 정해진 칸만 고칠 수 있어서(20261109000003) 이 두 칸은 아래 함수로만 바뀜

create or replace function public.set_room(p_room text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); kept text;
begin
  perform public.require_member();
  if p_room is null or p_room not in ('basic', 'sea') then raise exception 'bad_room'; end if; -- 방을 더하면 여기에도 더함
  select room_kept into kept from public.profiles where id = uid for update;
  if p_room <> 'basic' and p_room is distinct from kept and not public.has_access(uid) then raise exception 'subscription_required'; end if;
  update public.profiles set room_theme = p_room, room_kept = case when p_room = 'basic' then room_kept else p_room end
   where id = uid returning room_kept into kept;
  return jsonb_build_object('room_theme', p_room, 'room_kept', kept);
end $$;
revoke execute on function public.set_room(text) from public, anon;
grant execute on function public.set_room(text) to authenticated;
