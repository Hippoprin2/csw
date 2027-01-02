-- 가르친 동작 고치기·바꾸기는 구독 중에만 (2027-01-02 대표 결정: 무료는 1개를 가르치면 끝, MONETIZATION 5-2장)
-- 가르친 동작 자체는 구독이 없거나 끝나도 그대로 남고 축하에 나옴
create or replace function public.change_motion(p_id bigint, p_clip text, p_word text) returns public.user_motions
language plpgsql security definer set search_path = public as $$
declare k text; r public.user_motions;
begin
  perform public.require_member();
  if not public.has_access(auth.uid()) then raise exception 'subscription_required'; end if;
  k := public.clean_motion_word(p_word);
  if not exists (select 1 from public.maker_clips where id = p_clip and active) then raise exception 'bad_clip'; end if;
  update public.user_motions set clip_id = p_clip, word = k, updated_at = now()
   where id = p_id and user_id = auth.uid() returning * into r;
  if r.id is null then raise exception 'not_found'; end if;
  return r;
exception when unique_violation then raise exception 'word_taken';
end $$;
revoke execute on function public.change_motion(bigint, text, text) from public, anon;
grant execute on function public.change_motion(bigint, text, text) to authenticated;
