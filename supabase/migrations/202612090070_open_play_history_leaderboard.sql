begin;

create function public.paddle_stack_session_history(p_page integer default 1)
returns jsonb language sql stable security definer set search_path = '' as $$
  with page as materialized (
    select s.id as session_id, s.play_date, s.start_hour, s.end_hour
    from private.paddle_stack_sessions s
    where (select auth.uid()) is not null and private.paddle_stack_finalized_at(s) is not null
    order by s.play_date desc, s.start_hour desc, s.end_hour desc
    limit 13 offset ((greatest(p_page, 1)::bigint - 1) * 12)
  ), summaries as (
    select s.*, stats.match_count, stats.player_count, exists (
      select 1 from private.paddle_stack_players p
      where p.session_id = s.session_id and p.user_id = (select auth.uid())
    ) as attended
    from (select * from page order by play_date desc, start_hour desc, end_hour desc limit 12) s
    cross join lateral (
      select count(distinct m.id) as match_count, count(distinct m.player_id) as player_count
      from private.paddle_stack_finished_matches(s.session_id) m
    ) stats
  )
  select jsonb_build_object('has_more', (select count(*) > 12 from page),
    'sessions', coalesce(jsonb_agg(to_jsonb(s) order by s.play_date desc, s.start_hour desc, s.end_hour desc), '[]'::jsonb))
  from summaries s;
$$;

create function public.paddle_stack_monthly_leaderboard(p_month date default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with rules as (
    select 6 as minimum_matches, 2 as minimum_sessions,
      date_trunc('month', now() at time zone 'Asia/Manila')::date as current_month
  ), period as (
    select r.*, least(coalesce(date_trunc('month', p_month::timestamp)::date, r.current_month), r.current_month) as start_date
    from rules r
  ), sessions as materialized (
    select s.id, s.play_date, s.start_hour
    from private.paddle_stack_sessions s cross join period r
    where (select auth.uid()) is not null and s.play_date >= r.start_date
      and s.play_date < r.start_date + interval '1 month'
      and private.paddle_stack_finalized_at(s) is not null
  ), totals as (
    select p.user_id,
      (array_agg(coalesce(p.result_name, p.name) order by s.play_date desc, s.start_hour desc, s.id desc))[1] as check_in_name,
      count(distinct s.id) as sessions, count(*) as played,
      count(*) filter (where m.points_for > m.points_against) as wins,
      count(*) filter (where m.points_for < m.points_against) as losses,
      count(*) filter (where m.points_for = m.points_against) as draws,
      sum(m.points_for - m.points_against) as point_difference
    from sessions s
    cross join lateral private.paddle_stack_finished_matches(s.id) m
    join private.paddle_stack_players p on p.id = m.player_id and p.session_id = s.id
    where p.user_id is not null
    group by p.user_id
  ), places as (
    select t.user_id, rank() over (
      order by t.wins::numeric / t.played desc, t.wins desc, t.point_difference desc
    ) as place
    from totals t cross join rules r
    where t.played >= r.minimum_matches and t.sessions >= r.minimum_sessions
  ), standings as (
    select coalesce(nullif(btrim(profile.nickname), ''), t.check_in_name) as name,
      t.sessions, t.played, t.wins, t.losses, t.draws, t.point_difference, ranking.place,
      t.user_id = (select auth.uid()) as is_you,
      case when ranking.place = 1 and count(*) filter (where ranking.place = 1) over () = 1
        then profile.avatar_data end as leader_photo,
      row_number() over (order by ranking.place nulls last, t.wins::numeric / t.played desc,
        t.played desc, lower(coalesce(nullif(btrim(profile.nickname), ''), t.check_in_name)), t.user_id) as position
    from totals t
    left join places ranking using (user_id)
    left join public.player_profiles profile on profile.user_id = t.user_id
  )
  select jsonb_build_object(
    'month', r.start_date, 'current_month', r.current_month,
    'minimum_matches', r.minimum_matches, 'minimum_sessions', r.minimum_sessions,
    'first_month', coalesce((select date_trunc('month', min(s.play_date)::timestamp)::date
      from private.paddle_stack_sessions s where (select auth.uid()) is not null
        and private.paddle_stack_finalized_at(s) is not null), r.current_month),
    'players', coalesce((select jsonb_agg(to_jsonb(t) order by t.position) from standings t), '[]'::jsonb)
  ) from period r;
$$;

create or replace function public.paddle_stack_final_results(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  viewer uuid := auth.uid();
  participated boolean;
  profile_access boolean;
  finished_at timestamptz;
  rankings jsonb;
  champions jsonb;
  player_avatars jsonb;
  profile_player_ids jsonb;
  matches jsonb;
begin
  select * into session from private.paddle_stack_sessions where id = p_session;
  if not found then return null; end if;

  participated := exists (select 1 from private.paddle_stack_players p
    where p.session_id = p_session and p.user_id = viewer);
  finished_at := private.paddle_stack_visible_results_at(session, participated);
  profile_access := finished_at is not null;
  if viewer is not null and finished_at is null then
    finished_at := private.paddle_stack_finalized_at(session);
  end if;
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
    coalesce(jsonb_agg(p.id order by ranked.position) filter (where profile_access), '[]'::jsonb)
  into player_avatars, profile_player_ids
  from jsonb_array_elements(rankings->'players') with ordinality as ranked(player, position)
  join private.paddle_stack_players p on p.session_id = p_session and p.id = (ranked.player->>'id')::uuid
  left join public.player_profiles profile on profile.user_id = p.user_id
  where p.user_id is not null;

  if viewer is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'court_name', c.name, 'team_a', m.points_for, 'team_b', m.points_against,
      'players', (select jsonb_agg(coalesce(p.result_name, p.name, 'Player') order by member.position)
        from unnest(g.players) with ordinality as member(id, position)
        left join private.paddle_stack_players p on p.id = member.id and p.session_id = p_session)
    ) order by m.finished_at desc, m.id), '[]'::jsonb)
    into matches
    from private.paddle_stack_finished_matches(p_session) m
    join private.paddle_stack_games g on g.id = m.id and m.player_id = g.players[1]
    join private.paddle_stack_courts c using (session_id, court_id);
  end if;

  return jsonb_build_object('session_id', p_session, 'play_date', session.play_date,
    'start_hour', session.start_hour, 'end_hour', session.end_hour, 'finalized_at', finished_at,
    'rankings', rankings, 'champions', champions, 'player_avatars', player_avatars,
    'profile_player_ids', profile_player_ids) ||
    case when matches is not null then jsonb_build_object('matches', matches) else '{}'::jsonb end;
end;
$$;

revoke all on function public.paddle_stack_session_history(integer), public.paddle_stack_monthly_leaderboard(date)
  from public, anon, authenticated;
grant execute on function public.paddle_stack_session_history(integer), public.paddle_stack_monthly_leaderboard(date)
  to authenticated;

notify pgrst, 'reload schema';
commit;
