begin;

create or replace function public.paddle_stack_final_results(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  viewer uuid := auth.uid();
  participated boolean;
  finished_at timestamptz;
  rankings jsonb;
  champions jsonb;
  player_avatars jsonb;
begin
  select * into session from private.paddle_stack_sessions where id = p_session;
  if not found then return null; end if;
  finished_at := private.paddle_stack_finalized_at(session);
  if finished_at is null then return null; end if;

  participated := exists (select 1 from private.paddle_stack_players p
    where p.session_id = p_session and p.user_id = viewer);
  -- Keep the live board's public viewing window. Participants can revisit their own results later.
  if session.play_date < (now() at time zone 'Asia/Manila')::date
    and now() >= private.paddle_stack_time(session.play_date, session.end_hour + 2)
    and not participated and public.is_club_staff() is not true then
    return null;
  end if;

  rankings := private.paddle_stack_rankings(p_session);
  select coalesce(jsonb_agg(jsonb_build_object(
    'player_id', p.id, 'kudos', reactions.total, 'given', reactions.given,
    'can_give', participated and p.user_id is distinct from viewer
  ) order by winner.position), '[]'::jsonb)
  into champions
  from jsonb_array_elements(rankings->'players') with ordinality as winner(player, position)
  join private.paddle_stack_players p on p.id = (winner.player->>'id')::uuid
  cross join lateral (
    select count(*) as total, coalesce(bool_or(k.giver_id = viewer), false) as given
    from private.paddle_stack_kudos k where k.player_id = p.id and k.finalized_at = finished_at
  ) reactions
  where winner.player->>'rank' = '1';

  select coalesce(jsonb_object_agg(p.id, profile.avatar_data), '{}'::jsonb)
  into player_avatars
  from jsonb_array_elements(rankings->'players') as ranked(player)
  join private.paddle_stack_players p on p.session_id = p_session and p.id = (ranked.player->>'id')::uuid
  join public.player_profiles profile on profile.user_id = p.user_id
  where profile.avatar_data is not null;

  return jsonb_build_object('session_id', p_session, 'play_date', session.play_date,
    'start_hour', session.start_hour, 'end_hour', session.end_hour,
    'finalized_at', finished_at, 'rankings', rankings, 'champions', champions, 'player_avatars', player_avatars);
end;
$$;

notify pgrst, 'reload schema';
commit;
