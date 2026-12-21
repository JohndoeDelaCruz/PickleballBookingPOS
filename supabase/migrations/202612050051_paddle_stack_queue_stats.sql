begin;

-- Series points count completed wins in this session, independent of the board's recent results limit.
create function private.paddle_stack_waiting_stats(p_session uuid)
returns jsonb language sql stable set search_path = '' as $$
  with finished as (
    select g.id, g.started_at, g.finished_at, g.players,
      cardinality(array_positions(g.points, 1::smallint)) as score_a,
      cardinality(array_positions(g.points, 2::smallint)) as score_b
    from private.paddle_stack_games g
    where g.session_id = p_session and g.finished_at is not null
  ), matches as (
    select f.id, f.started_at, f.finished_at, player.id as player_id,
      case when member.position <= 2 then f.score_a else f.score_b end as points_for,
      case when member.position <= 2 then f.score_b else f.score_a end as points_against,
      case when member.position <= 2 then f.players[3:4] else f.players[1:2] end as opponent_ids
    from finished f
    cross join lateral unnest(f.players) with ordinality as member(id, position)
    join private.paddle_stack_players player on player.id = member.id
    where player.session_id = p_session and player.state = 'waiting'
  ), ranked as (
    select m.*,
      count(*) filter (where m.points_for > m.points_against) over (partition by m.player_id) as series_points,
      row_number() over (partition by m.player_id order by m.finished_at desc, m.started_at desc, m.id desc) as recency
    from matches m
  )
  select coalesce(jsonb_object_agg(r.player_id, jsonb_build_object(
    'series_points', r.series_points,
    'last_match', jsonb_build_object(
      'points_for', r.points_for, 'points_against', r.points_against,
      'opponents', (select jsonb_agg(p.name order by opponent.position)
        from unnest(r.opponent_ids) with ordinality as opponent(id, position)
        join private.paddle_stack_players p on p.id = opponent.id)
    )
  )), '{}'::jsonb)
  from ranked r
  where r.recency = 1;
$$;

revoke all on function private.paddle_stack_waiting_stats(uuid) from public, anon, authenticated;

create or replace function public.get_paddle_stack(p_session uuid, p_key uuid default null, p_staff boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  show_staff boolean := p_staff is true and public.is_club_staff();
  today date := (now() at time zone 'Asia/Manila')::date;
  expired boolean;
begin
  select * into session from private.paddle_stack_sessions where id = p_session;
  if not found then return null; end if;
  expired := now() >= private.paddle_stack_time(session.play_date, session.end_hour + 2);
  if not show_staff and session.play_date < today and expired then return null; end if;
  return jsonb_build_object(
    'id', session.id, 'play_date', session.play_date, 'start_hour', session.start_hour,
    'end_hour', session.end_hour, 'capacity', session.capacity,
    'status', case
      when session.closed_at is not null or expired then 'closed'
      when now() >= private.paddle_stack_time(session.play_date, session.end_hour) then 'ending'
      when now() < private.paddle_stack_time(session.play_date, session.start_hour) then 'check_in'
      else 'playing' end,
    'score_court', (select c.court_id from private.paddle_stack_courts c
      where c.session_id = session.id and c.score_key = p_key and not expired and session.closed_at is null),
    'next_players', case when session.closed_at is null and not expired
      then to_jsonb(private.paddle_stack_next_players(p_session)) else '[]'::jsonb end,
    'waiting', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name)
      || case when show_staff and p.skill_level is not null
        then jsonb_build_object('skill_level', p.skill_level) else '{}'::jsonb end
      order by p.queue_number, p.id)
      from private.paddle_stack_players p where p.session_id = session.id and p.state = 'waiting'
        and session.closed_at is null and not expired), '[]'::jsonb),
    'resting', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name)
      || case when show_staff and p.skill_level is not null
        then jsonb_build_object('skill_level', p.skill_level) else '{}'::jsonb end
      order by p.queue_number, p.id)
      from private.paddle_stack_players p where p.session_id = session.id and p.state = 'resting'
        and show_staff and session.closed_at is null and not expired), '[]'::jsonb),
    'checked_in', (select count(*) from private.paddle_stack_players p where p.session_id = session.id and p.state <> 'left'),
    'courts', coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.court_id, 'name', c.name, 'active', coalesce(venue_court.active, false),
      'has_scorekeeper', show_staff and c.score_key is not null,
      'game', (select private.paddle_stack_game_view(g) from private.paddle_stack_games g
        where g.session_id = session.id and g.court_id = c.court_id
          and (g.finished_at is not null or not expired)
        order by g.started_at desc, g.id desc limit 1)
      ) order by c.court_id)
      from private.paddle_stack_courts c left join public.courts venue_court on venue_court.id = c.court_id
      where c.session_id = session.id), '[]'::jsonb),
    'results', coalesce((select jsonb_agg(private.paddle_stack_game_view(g.game) ||
      jsonb_build_object('court_name', g.court_name) order by g.finished_at desc, g.id desc)
      from (select games as game, games.id, games.finished_at, c.name as court_name
        from private.paddle_stack_games games
        join private.paddle_stack_courts c using (session_id, court_id)
        where games.session_id = session.id and games.finished_at is not null and show_staff
        order by games.finished_at desc, games.id desc limit 12) g), '[]'::jsonb)
  ) || case when show_staff and session.closed_at is null and not expired then
    jsonb_build_object('player_stats', private.paddle_stack_waiting_stats(session.id))
  else '{}'::jsonb end;
end;
$$;

notify pgrst, 'reload schema';
commit;
