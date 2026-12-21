begin;

create function public.paddle_stack_player_home()
returns jsonb language sql stable security definer set search_path = '' as $$
  with entries as (
    select s.id as session_id, s.play_date, s.start_hour, s.end_hour,
      case
        when game.id is not null then 'playing'
        when now() >= private.paddle_stack_time(s.play_date, s.end_hour) then 'ending'
        when p.state = 'resting' then 'resting'
        when not lineup.started then 'opening'
        when cardinality(lineup.next_players) = 4 and p.id = any(lineup.next_players) then 'next'
        else 'waiting'
      end as status,
      game.court_name,
      case when p.state = 'waiting' and lineup.started
        and now() < private.paddle_stack_time(s.play_date, s.end_hour) then (
          select 1 + count(*)
          from private.paddle_stack_players earlier
          where earlier.session_id = p.session_id and earlier.state = 'waiting'
            and (earlier.queue_number, earlier.id) < (p.queue_number, p.id)
        ) end as position
    from private.paddle_stack_players p
    join private.paddle_stack_sessions s on s.id = p.session_id
    cross join lateral (
      select exists (select 1 from private.paddle_stack_games g where g.session_id = s.id) as started,
        private.paddle_stack_next_players(s.id) as next_players
    ) lineup
    left join lateral (
      select g.id, c.name as court_name
      from private.paddle_stack_games g
      join private.paddle_stack_courts c on (c.session_id, c.court_id) = (g.session_id, g.court_id)
      where g.session_id = s.id and g.finished_at is null and p.state = 'playing' and p.id = any(g.players)
      order by g.started_at desc, g.id desc
      limit 1
    ) game on true
    where p.user_id = (select auth.uid()) and p.state <> 'left' and s.closed_at is null
      and now() < private.paddle_stack_time(s.play_date, s.end_hour + 2)
  )
  select jsonb_build_object(
    'matches', coalesce((select jsonb_agg(to_jsonb(m) order by m.court_name, m.session_id, m.game->>'id')
      from public.current_paddle_stack_matches() m), '[]'::jsonb),
    'queue', coalesce((select jsonb_agg(to_jsonb(e) order by (e.status = 'playing') desc, e.play_date, e.start_hour)
      from entries e), '[]'::jsonb)
  );
$$;

revoke all on function public.paddle_stack_player_home() from public, anon, authenticated;
grant execute on function public.paddle_stack_player_home() to authenticated;

notify pgrst, 'reload schema';
commit;
