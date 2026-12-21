begin;

create or replace function private.paddle_stack_choose_match(p_session uuid, p_pool uuid[])
returns table (lineup uuid[], teams uuid[])
language sql stable set search_path = '' as $$
  with candidates as materialized (
    select p.id, candidate.position,
      case p.skill_level when 'beginner' then 1 when 'advanced' then 3 else 2 end as skill
    from unnest(p_pool) with ordinality as candidate(id, position)
    join private.paddle_stack_players p on p.id = candidate.id and p.session_id = p_session
  ), scored_games as materialized (
    select g.id, g.players, g.finished_at, g.started_at,
      sign(cardinality(array_positions(g.points, 1::smallint)) - cardinality(array_positions(g.points, 2::smallint))) as result
    from private.paddle_stack_games g
    where g.session_id = p_session and g.players && p_pool
      and g.finished_at is not null and g.voided_at is null and cardinality(g.points) > 0
  ), appearances as materialized (
    select c.id as player_id, g.players, member.position <= 2 as team_a,
      case when member.position <= 2 then g.result else -g.result end as result,
      row_number() over (partition by c.id order by g.finished_at desc, g.started_at desc, g.id desc) as recency
    from scored_games g
    cross join lateral unnest(g.players) with ordinality as member(id, position)
    join candidates c on c.id = member.id
  ), roles as materialized (
    select a.player_id, peer.id as peer_id, a.team_a = (peer.position <= 2) as teamed,
      count(*) as encounters, min(a.recency) as last_encounter
    from appearances a
    cross join lateral unnest(a.players) with ordinality as peer(id, position)
    where peer.id <> a.player_id
    group by a.player_id, peer.id, teamed
  ), coverage as (
    -- Each player has one teammate and two opponents per game. Give the two roles equal total weight.
    select player_id,
      sum((encounters - 1) * case when teamed then 2 else 1 end)::numeric /
        sum(encounters * case when teamed then 2 else 1 end) as repeat_share
    from roles group by player_id
  ), players as materialized (
    select c.*, coalesce(a.result, 0) as last_result, coalesce(v.repeat_share, 0) as repeat_share
    from candidates c
    left join appearances a on a.player_id = c.id and a.recency = 1
    left join coverage v on v.player_id = c.id
  ), matchups as (
    select array[a.id, b.id, c.id, d.id] as lineup, array[c.position, d.position] as queue_order,
      split.teams, split.order_in_lineup, abs(split.skill_difference) as skill_gap, abs(split.result_difference) as result_gap
    from players a
    join players b on b.position = 2
    join players c on c.position >= 3
    join players d on d.position > c.position
    cross join lateral (values
      (array[a.id, b.id, c.id, d.id], 1,
        a.skill + b.skill - c.skill - d.skill, a.last_result + b.last_result - c.last_result - d.last_result),
      (array[a.id, c.id, b.id, d.id], 2,
        a.skill + c.skill - b.skill - d.skill, a.last_result + c.last_result - b.last_result - d.last_result),
      (array[a.id, d.id, b.id, c.id], 3,
        a.skill + d.skill - b.skill - c.skill, a.last_result + d.last_result - b.last_result - c.last_result)
    ) split(teams, order_in_lineup, skill_difference, result_difference)
    where a.position = 1
  )
  select m.lineup, m.teams
  from matchups m
  cross join lateral (
    select count(*) as repeat_group
    from scored_games g where g.players @> m.lineup
  ) groups
  cross join lateral (
    select coalesce(sum(weight.value) filter (where r.encounters is null), 0) as first_encounters,
      coalesce(sum(weight.value * p.repeat_share) filter (where r.encounters is null), 0) as variety_for_players_with_repeats,
      coalesce(sum(weight.value) filter (where r.last_encounter = 1), 0) as immediate_repeats,
      coalesce(sum(weight.value * r.encounters), 0) as total_repeats
    from unnest(m.teams) with ordinality as member(id, position)
    join players p on p.id = member.id
    cross join unnest(m.teams) with ordinality as peer(id, position)
    cross join lateral (values ((member.position <= 2) = (peer.position <= 2))) as relationship(teamed)
    cross join lateral (values (case when relationship.teamed then 2 else 1 end)) as weight(value)
    left join roles r on r.player_id = member.id and r.peer_id = peer.id and r.teamed = relationship.teamed
    where peer.id <> member.id
  ) variety
  -- The first two queue positions are protected by the candidate combinations above.
  -- Keep the existing skill tolerance, then maximize first-time teammates and opponents.
  order by greatest(m.skill_gap - 2, 0), variety.first_encounters desc, variety.variety_for_players_with_repeats desc,
    groups.repeat_group, variety.immediate_repeats, variety.total_repeats,
    m.queue_order, m.skill_gap, m.result_gap, m.order_in_lineup
  limit 1;
$$;

commit;
