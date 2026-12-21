begin;

alter table private.paddle_stack_games
  add column voided_at timestamptz check (voided_at is null or finished_at is not null);

create or replace function public.paddle_stack_score(
  p_session uuid, p_game uuid, p_revision int, p_action text, p_key uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  game private.paddle_stack_games%rowtype;
  team smallint;
  player_id uuid;
begin
  -- Check the capability before locking, then recheck after locking in case
  -- staff revoked or rotated the link while this request was waiting.
  select * into game from private.paddle_stack_games where id = p_game and session_id = p_session;
  if not found or not (public.is_club_staff() or exists (select 1 from private.paddle_stack_courts c
    where c.session_id = p_session and c.court_id = game.court_id and c.score_key = p_key)) then
    raise exception 'Paddle Stack: A valid scorekeeper link is required.';
  end if;
  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if session.closed_at is not null or now() >= private.paddle_stack_time(session.play_date, session.end_hour + 2) then
    raise exception 'Paddle Stack: This session is closed.';
  end if;
  if not public.is_club_staff() and not exists (select 1 from private.paddle_stack_courts c
    where c.session_id = p_session and c.court_id = game.court_id and c.score_key = p_key) then
    raise exception 'Paddle Stack: This scorekeeper link has expired.';
  end if;
  select * into game from private.paddle_stack_games where id = p_game and session_id = p_session;
  if game.finished_at is not null or game.revision is distinct from p_revision then
    raise exception 'Paddle Stack: The game changed. Check the latest score before trying again.';
  end if;
  if p_action = 'cancel' and public.is_club_staff() is not true then
    raise exception 'Paddle Stack: Staff access is required to cancel a game.';
  end if;
  case p_action
    when 'point_a', 'point_b' then
      team := case when p_action = 'point_a' then 1 else 2 end;
      if cardinality(array_positions(game.points, team)) >= 99 then
        raise exception 'Paddle Stack: The maximum score is 99.';
      end if;
      update private.paddle_stack_games set points = array_append(points, team), revision = revision + 1 where id = p_game;
    when 'undo' then
      if cardinality(game.points) = 0 then raise exception 'Paddle Stack: There is no point to undo.'; end if;
      update private.paddle_stack_games set points = points[1:cardinality(points)-1], revision = revision + 1 where id = p_game;
    when 'cancel' then
      update private.paddle_stack_games
        set finished_at = now(), voided_at = now(), revision = revision + 1
        where id = p_game;
      -- A missed call keeps the players' existing places in the waiting queue.
      update private.paddle_stack_players set state = 'waiting'
        where session_id = p_session and state = 'playing' and id = any(game.players);
    when 'finish' then
      if cardinality(game.points) = 0 then
        raise exception 'Paddle Stack: Add a point before finishing, or ask staff to cancel the game.';
      end if;
      update private.paddle_stack_games set finished_at = now(), revision = revision + 1 where id = p_game;
      -- The session lock keeps this group behind anyone already waiting.
      -- Retain the players' original queue order even if teams were rearranged.
      for player_id in
        select id from private.paddle_stack_players
        where session_id = p_session and state = 'playing' and id = any(game.players)
        order by queue_number, id
      loop
        update private.paddle_stack_players
          set state = 'waiting', queue_number = nextval('private.paddle_stack_queue_number')
          where id = player_id;
      end loop;
    else
      raise exception 'Paddle Stack: Choose a valid scoring action.';
  end case;
end;
$$;

create or replace function private.paddle_stack_finished_matches(p_session uuid)
returns table (
  player_id uuid, id uuid, started_at timestamptz, finished_at timestamptz,
  points_for int, points_against int, opponent_ids uuid[]
)
language sql stable set search_path = '' as $$
  with finished as (
    select g.id, g.started_at, g.finished_at, g.players,
      cardinality(array_positions(g.points, 1::smallint)) as score_a,
      cardinality(array_positions(g.points, 2::smallint)) as score_b
    from private.paddle_stack_games g
    where g.session_id = p_session and g.finished_at is not null
      and g.voided_at is null and cardinality(g.points) > 0
  )
  select member.id, f.id, f.started_at, f.finished_at,
    case when member.position <= 2 then f.score_a else f.score_b end,
    case when member.position <= 2 then f.score_b else f.score_a end,
    case when member.position <= 2 then f.players[3:4] else f.players[1:2] end
  from finished f
  cross join lateral unnest(f.players) with ordinality as member(id, position);
$$;

create or replace function private.paddle_stack_pair_game()
returns trigger language plpgsql set search_path = '' as $$
declare
  teams uuid[];
begin
  -- Examine each player's last three games in this session.
  with players as (
    select p.id, player.position,
      case p.skill_level when 'beginner' then 1 when 'advanced' then 3 else 2 end as skill
    from unnest(new.players) with ordinality as player(id, position)
    join private.paddle_stack_players p on p.id = player.id
  ), recent_games as (
    select p.id as player_id, g.players,
      case when p.id = any(g.players[1:2]) then g.players[1:2] else g.players[3:4] end as previous_team,
      case when p.id = any(g.players[1:2]) then g.result else -g.result end as result,
      g.recency
    from players p
    cross join lateral (
      select g.players,
        sign(cardinality(array_positions(g.points, 1::smallint)) - cardinality(array_positions(g.points, 2::smallint))) as result,
        row_number() over (order by g.finished_at desc, g.started_at desc, g.id desc) as recency
      from private.paddle_stack_games g
      where g.session_id = new.session_id and g.finished_at is not null and p.id = any(g.players)
        and g.voided_at is null and cardinality(g.points) > 0
      order by g.finished_at desc, g.started_at desc, g.id desc
      limit 3
    ) g
  ), player_history as (
    select p.*, coalesce(g.result, 0) as last_result
    from players p left join recent_games g on g.player_id = p.id and g.recency = 1
  ), pairings as (
    select array[a.id, b.id] as team_a, array[c.id, d.id] as team_b,
      abs(a.skill + b.skill - c.skill - d.skill) as skill_gap,
      abs(a.last_result + b.last_result - c.last_result - d.last_result) as result_gap
    from (values (2, 3, 4), (3, 2, 4), (4, 2, 3)) as pairing(partner, opponent, other_opponent)
    join player_history a on a.position = 1
    join player_history b on b.position = pairing.partner
    join player_history c on c.position = pairing.opponent
    join player_history d on d.position = pairing.other_opponent
  )
  select pairing.team_a || pairing.team_b into teams
  from pairings pairing
  cross join lateral (
    select count(*) filter (where other.id = any(g.previous_team) and other.id = any(side.team)) as repeat_partners,
      count(*) filter (where other.id <> all(g.previous_team) and other.id = any(side.opponents)) as repeat_opponents
    from (values (pairing.team_a, pairing.team_b), (pairing.team_b, pairing.team_a)) as side(team, opponents)
    join recent_games g on g.player_id = any(side.team)
    cross join lateral unnest(g.players) as other(id)
    where other.id <> g.player_id
  ) repeats
  order by pairing.skill_gap, repeats.repeat_partners, repeats.repeat_opponents, pairing.result_gap, random()
  limit 1;

  new.players := teams;
  return new;
end;
$$;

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
    'opening_shuffle_pending', session.closed_at is null
      and now() < private.paddle_stack_time(session.play_date, session.end_hour)
      and not exists (select 1 from private.paddle_stack_games where session_id = p_session),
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
          and g.voided_at is null
          and (case when g.finished_at is null then not expired else cardinality(g.points) > 0 end)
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
          and games.voided_at is null and cardinality(games.points) > 0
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
