begin;

create function public.paddle_stack_reopen(p_session uuid, p_closed_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  venue jsonb;
begin
  perform private.pos_require_staff(true);
  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if not found then
    raise exception 'Paddle Stack: This session is unavailable.';
  end if;
  select to_jsonb(v) into venue from public.venue_settings v where v.id for share;
  if clock_timestamp() >= private.paddle_stack_time(session.play_date, session.end_hour) then
    raise exception 'Paddle Stack: The scheduled session has ended.';
  end if;
  if session.closed_at is null then return; end if;
  if session.closed_at is distinct from p_closed_at then
    raise exception 'Paddle Stack: This session was closed again. Check the board before reopening.';
  end if;
  if not exists (
    select 1 from public.resolve_schedule_blocks(venue, session.play_date) b
    where b.kind = 'open_play' and (b.start_hour, b.end_hour) = (session.start_hour, session.end_hour)
  ) then
    raise exception 'Paddle Stack: This Open Play session is no longer on the schedule.';
  end if;

  -- Scorer links expired when the session closed.
  update private.paddle_stack_courts set score_key = null
    where session_id = p_session and score_key is not null;
  update private.paddle_stack_sessions set closed_at = null where id = p_session;
end;
$$;

revoke all on function public.paddle_stack_reopen(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.paddle_stack_reopen(uuid, timestamptz) to authenticated;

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
        order by games.finished_at desc, games.id desc limit 12) g), '[]'::jsonb),
    'rankings', private.paddle_stack_rankings(session.id)
  ) || case when show_staff and session.closed_at is null and not expired then
    jsonb_build_object('player_stats', private.paddle_stack_waiting_stats(session.id))
  when show_staff and session.closed_at is not null
    and now() < private.paddle_stack_time(session.play_date, session.end_hour)
    and public.is_staff() then
    jsonb_build_object('reopen_closed_at', session.closed_at)
  else '{}'::jsonb end;
end;
$$;

notify pgrst, 'reload schema';
commit;
