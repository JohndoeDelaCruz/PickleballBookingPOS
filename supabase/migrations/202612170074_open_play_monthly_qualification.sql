begin;

create or replace function public.paddle_stack_monthly_leaderboard(p_month date default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with calendar as (
    select date_trunc('month', now() at time zone 'Asia/Manila')::date as current_month
  ), period as (
    select c.current_month,
      least(coalesce(date_trunc('month', p_month::timestamp)::date, c.current_month), c.current_month) as start_date
    from calendar c
  ), rules as (
    select p.*,
      case when p.start_date >= date '2026-12-01' then 25 else 6 end as minimum_matches,
      case when p.start_date >= date '2026-12-01' then 5 else 2 end as minimum_sessions
    from period p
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
      profile.avatar_data,
      -- Retain the previous leader field for clients that have yet to update.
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
  ) from rules r;
$$;

commit;
