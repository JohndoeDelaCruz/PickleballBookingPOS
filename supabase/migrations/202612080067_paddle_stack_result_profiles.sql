begin;

create function private.paddle_stack_visible_results_at(
  p_session private.paddle_stack_sessions, p_participated boolean
)
returns timestamptz language sql stable set search_path = '' as $$
  select case
    when p_session.play_date < (now() at time zone 'Asia/Manila')::date
      and now() >= private.paddle_stack_time(p_session.play_date, p_session.end_hour + 2)
      and not p_participated and public.is_club_staff() is not true then null
    else private.paddle_stack_finalized_at(p_session)
  end;
$$;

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
  profile_player_ids jsonb;
begin
  select * into session from private.paddle_stack_sessions where id = p_session;
  if not found then return null; end if;
  participated := exists (select 1 from private.paddle_stack_players p
    where p.session_id = p_session and p.user_id = viewer);
  finished_at := private.paddle_stack_visible_results_at(session, participated);
  if finished_at is null then return null; end if;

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

  select coalesce(jsonb_object_agg(p.id, profile.avatar_data) filter (where profile.avatar_data is not null), '{}'::jsonb),
    coalesce(jsonb_agg(p.id order by ranked.position), '[]'::jsonb)
  into player_avatars, profile_player_ids
  from jsonb_array_elements(rankings->'players') with ordinality as ranked(player, position)
  join private.paddle_stack_players p on p.session_id = p_session and p.id = (ranked.player->>'id')::uuid
  left join public.player_profiles profile on profile.user_id = p.user_id
  where p.user_id is not null;

  return jsonb_build_object('session_id', p_session, 'play_date', session.play_date,
    'start_hour', session.start_hour, 'end_hour', session.end_hour,
    'finalized_at', finished_at, 'rankings', rankings, 'champions', champions,
    'player_avatars', player_avatars, 'profile_player_ids', profile_player_ids);
end;
$$;

create function public.paddle_stack_result_profile(p_session uuid, p_player uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nickname', coalesce(nullif(btrim(profile.nickname), ''), p.result_name, p.name),
    'bio', coalesce(profile.bio, ''),
    'skill_level', profile.skill_level,
    'playing_hand', profile.playing_hand,
    'avatar_data', profile.avatar_data,
    'cover_data', profile.cover_data
  )
  from private.paddle_stack_players p
  join private.paddle_stack_sessions s on s.id = p.session_id
  left join public.player_profiles profile on profile.user_id = p.user_id
  where p.session_id = p_session and p.id = p_player and p.user_id is not null
    and private.paddle_stack_visible_results_at(s, exists (
      select 1 from private.paddle_stack_players viewer
      where viewer.session_id = p_session and viewer.user_id = (select auth.uid())
    )) is not null
    and exists (
      select 1 from private.paddle_stack_finished_matches(s.id) m
      where m.player_id = p.id and m.points_for + m.points_against > 0
    );
$$;

revoke all on function private.paddle_stack_visible_results_at(private.paddle_stack_sessions, boolean),
  public.paddle_stack_result_profile(uuid, uuid) from public, anon, authenticated;
grant execute on function public.paddle_stack_result_profile(uuid, uuid) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
