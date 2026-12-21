begin;

alter table private.paddle_stack_players
  add column result_name text check (char_length(result_name) between 1 and 100);

create function private.paddle_stack_latest_result_player(p_user uuid)
returns uuid language sql stable set search_path = '' as $$
  select p.id
  from private.paddle_stack_players p
  join private.paddle_stack_sessions s on s.id = p.session_id
  where p.user_id = p_user and private.paddle_stack_finalized_at(s) is not null
    and exists (
      select 1 from private.paddle_stack_finished_matches(s.id) m
      where m.player_id = p.id and m.points_for + m.points_against > 0
    )
  order by s.play_date desc, s.start_hour desc, s.id
  limit 1;
$$;

revoke all on function private.paddle_stack_latest_result_player(uuid) from public, anon, authenticated;

create or replace function private.sync_player_account_name()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  updated_name text := nullif(btrim(regexp_replace(new.nickname, '[[:space:]]+', ' ', 'g')), '');
begin
  if updated_name is not null then
    update auth.users u
      set raw_user_meta_data = jsonb_set(coalesce(u.raw_user_meta_data, '{}'::jsonb),
        '{full_name}', to_jsonb(updated_name))
      where u.id = new.user_id
        and (u.raw_user_meta_data->>'full_name') is distinct from updated_name;

    if tg_op = 'INSERT' or new.nickname is distinct from old.nickname then
      update private.paddle_stack_players p set result_name = updated_name
      where p.id = private.paddle_stack_latest_result_player(new.user_id)
        and coalesce(p.result_name, p.name) is distinct from updated_name;
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.paddle_stack_rankings(p_session uuid)
returns jsonb language sql stable set search_path = '' as $$
  with rules as (select 3 as minimum_games),
  totals as (
    select p.id, coalesce(p.result_name, p.name) as name, count(*) as played,
      count(*) filter (where m.points_for > m.points_against) as wins,
      count(*) filter (where m.points_for < m.points_against) as losses,
      count(*) filter (where m.points_for = m.points_against) as draws,
      sum(m.points_for) as points_for, sum(m.points_against) as points_against
    from private.paddle_stack_finished_matches(p_session) m
    join private.paddle_stack_players p on p.id = m.player_id
    where p.session_id = p_session and m.points_for + m.points_against > 0
    group by p.id
  ), ranked as (
    select t.id, rank() over (order by t.wins::numeric / t.played desc, t.wins desc,
      t.points_for - t.points_against desc) as place
    from totals t
    cross join rules
    where t.played >= rules.minimum_games
  )
  select jsonb_build_object('minimum_games', rules.minimum_games, 'players', (
    select coalesce(jsonb_agg(to_jsonb(t) || jsonb_build_object('rank', r.place)
      order by r.place nulls last, lower(t.name), t.id), '[]'::jsonb)
    from totals t left join ranked r using (id)
  )) from rules;
$$;

-- Apply existing profile names to each player's latest result as part of the rollout.
with profile_names as (
  select user_id, nullif(btrim(regexp_replace(nickname, '[[:space:]]+', ' ', 'g')), '') as name
  from public.player_profiles
)
update private.paddle_stack_players p set result_name = profile.name
from profile_names profile
where profile.name is not null
  and p.id = private.paddle_stack_latest_result_player(profile.user_id)
  and p.name is distinct from profile.name;

commit;
