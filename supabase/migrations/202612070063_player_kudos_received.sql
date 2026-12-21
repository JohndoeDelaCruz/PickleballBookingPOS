begin;

create or replace function public.paddle_stack_my_recognition(p_include_titles boolean default true)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  latest jsonb;
  titles jsonb := '[]'::jsonb;
  total_kudos bigint := 0;
begin
  select to_jsonb(s) - 'player_id' into latest
  from private.paddle_stack_my_final_sessions() s
  order by s.play_date desc, s.start_hour desc, s.session_id
  limit 1;

  if p_include_titles then
    with awards as (
      select s.session_id, s.play_date, s.start_hour, s.end_hour, (
        select count(*) from private.paddle_stack_kudos k
        where k.player_id = s.player_id and k.finalized_at = private.paddle_stack_finalized_at(session)
      ) as kudos_received
      from private.paddle_stack_my_final_sessions() s
      join private.paddle_stack_sessions session on session.id = s.session_id
      where exists (
        select 1 from jsonb_array_elements(private.paddle_stack_rankings(s.session_id)->'players') as ranked(player)
        where ranked.player->>'rank' = '1' and ranked.player->>'id' = s.player_id::text
      )
    ), recent_awards as (
      select * from awards order by play_date desc, start_hour desc, session_id limit 6
    )
    select
      coalesce((select jsonb_agg(to_jsonb(a) order by a.play_date desc, a.start_hour desc, a.session_id) from recent_awards a), '[]'::jsonb),
      coalesce((select sum(a.kudos_received) from awards a), 0)
    into titles, total_kudos;
  end if;

  return jsonb_build_object('latest_session', latest, 'titles', titles, 'total_kudos', total_kudos);
end;
$$;

notify pgrst, 'reload schema';
commit;
