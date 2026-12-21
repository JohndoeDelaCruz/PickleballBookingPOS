begin;

create index paddle_stack_scored_match_history
  on private.paddle_stack_games(session_id, finished_at desc, started_at desc, id desc)
  where finished_at is not null and voided_at is null and cardinality(points) > 0;

-- The first two players are fixed. The remaining two can come from the next four.
-- Once four leave the first six, anyone passed over is among the next two waiting.
create function private.paddle_stack_choose_match(p_session uuid, p_pool uuid[])
returns table (lineup uuid[], teams uuid[])
language sql stable set search_path = '' as $$
  with candidates as materialized (
    select p.id, candidate.position,
      case p.skill_level when 'beginner' then 1 when 'advanced' then 3 else 2 end as skill
    from unnest(p_pool) with ordinality as candidate(id, position)
    join private.paddle_stack_players p on p.id = candidate.id and p.session_id = p_session
  ), recent as materialized (
    select c.id as player_id, g.players,
      case when c.id = any(g.players[1:2]) then g.players[1:2] else g.players[3:4] end as partners,
      case when c.id = any(g.players[1:2]) then g.result else -g.result end as result,
      row_number() over (partition by c.id order by g.finished_at desc, g.started_at desc, g.id desc) as recency
    from candidates c
    cross join lateral (
      select game.id, game.players, game.finished_at, game.started_at,
        sign(cardinality(array_positions(game.points, 1::smallint)) - cardinality(array_positions(game.points, 2::smallint))) as result
      from private.paddle_stack_games game
      where game.session_id = p_session and c.id = any(game.players)
        and game.finished_at is not null and game.voided_at is null and cardinality(game.points) > 0
      order by game.finished_at desc, game.started_at desc, game.id desc
      limit 6
    ) g
  ), players as (
    select c.*, coalesce(r.result, 0) as last_result
    from candidates c left join recent r on r.player_id = c.id and r.recency = 1
  ), matchups as (
    select array[a.id, b.id, c.id, d.id] as lineup,
      array[c.position, d.position] as queue_order, split.team_a, split.team_b, split.order_in_lineup,
      abs(split.skill_difference) as skill_gap, abs(split.result_difference) as result_gap
    from players a
    join players b on b.position = 2
    join players c on c.position >= 3
    join players d on d.position > c.position
    cross join lateral (values
      (array[a.id, b.id], array[c.id, d.id], 1,
        a.skill + b.skill - c.skill - d.skill, a.last_result + b.last_result - c.last_result - d.last_result),
      (array[a.id, c.id], array[b.id, d.id], 2,
        a.skill + c.skill - b.skill - d.skill, a.last_result + c.last_result - b.last_result - d.last_result),
      (array[a.id, d.id], array[b.id, c.id], 3,
        a.skill + d.skill - b.skill - c.skill, a.last_result + d.last_result - b.last_result - c.last_result)
    ) split(team_a, team_b, order_in_lineup, skill_difference, result_difference)
    where a.position = 1
  )
  select m.lineup, m.team_a || m.team_b
  from matchups m
  cross join lateral (
    select coalesce(max(7 - r.recency) filter (where r.players @> m.lineup), 0) as recent_rematch,
      coalesce(sum((7 - r.recency) * (
        -- Seeing the same player still counts when they switch sides. Repeat
        -- partners cost more than repeat opponents, especially in the last game.
        1 + case
          when other.id = any(side.team) and other.id = any(r.partners) then 3
          when other.id = any(side.opponents) and other.id <> all(r.partners) then 2
          else 0
        end
      )), 0) as repeat_cost
    from (values (m.team_a, m.team_b), (m.team_b, m.team_a)) side(team, opponents)
    join recent r on r.player_id = any(side.team)
    cross join lateral unnest(r.players) as other(id)
    where other.id <> r.player_id and other.id = any(m.lineup)
  ) history
  -- Consider variety among reasonably balanced teams. Larger skill gaps lose first.
  -- Tie-breaking by queue order keeps predictions stable across all boards.
  order by greatest(m.skill_gap - 2, 0), history.recent_rematch, history.repeat_cost,
    m.queue_order, m.skill_gap, m.result_gap, m.order_in_lineup
  limit 1;
$$;

revoke all on function private.paddle_stack_choose_match(uuid, uuid[]) from public, anon, authenticated;

create or replace function private.paddle_stack_next_players(p_session uuid)
returns uuid[] language sql stable set search_path = '' as $$
  with pool as (
    select array(
      select p.id
      from private.paddle_stack_players p
      where p.session_id = p_session and p.state = 'waiting'
      order by p.queue_number, p.id
      limit 6
    ) as ids
  )
  select case
    when cardinality(pool.ids) <= 4 or not exists (
      select 1 from private.paddle_stack_games g
      where g.session_id = p_session and g.finished_at is not null
        and g.voided_at is null and cardinality(g.points) > 0
        and g.players && pool.ids
    ) then pool.ids[1:4]
    else (select matchup.lineup from private.paddle_stack_choose_match(p_session, pool.ids) matchup)
  end
  from pool;
$$;

create or replace function private.paddle_stack_pair_game()
returns trigger language plpgsql set search_path = '' as $$
begin
  select matchup.teams into new.players
  from private.paddle_stack_choose_match(new.session_id, new.players) matchup;
  return new;
end;
$$;

notify pgrst, 'reload schema';
commit;
