begin;

create table private.paddle_stack_kudos (
  player_id uuid not null references private.paddle_stack_players(id) on delete cascade,
  finalized_at timestamptz not null,
  giver_id uuid not null references auth.users(id) on delete cascade,
  primary key (player_id, finalized_at, giver_id)
);

create index paddle_stack_kudos_giver on private.paddle_stack_kudos (giver_id);
alter table private.paddle_stack_kudos enable row level security;
revoke all on private.paddle_stack_kudos from public, anon, authenticated;

create function private.paddle_stack_finalized_at(p_session private.paddle_stack_sessions)
returns timestamptz language sql stable set search_path = '' as $$
  select case
    when exists (select 1 from private.paddle_stack_games g
      where g.session_id = p_session.id and g.finished_at is null) then null
    when p_session.closed_at is not null then p_session.closed_at
    when now() >= private.paddle_stack_time(p_session.play_date, p_session.end_hour + 2)
      then private.paddle_stack_time(p_session.play_date, p_session.end_hour + 2)
  end;
$$;

create function public.paddle_stack_final_results(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  viewer uuid := auth.uid();
  participated boolean;
  finished_at timestamptz;
  rankings jsonb;
  champions jsonb;
begin
  select * into session from private.paddle_stack_sessions where id = p_session;
  if not found then return null; end if;
  finished_at := private.paddle_stack_finalized_at(session);
  if finished_at is null then return null; end if;

  participated := exists (select 1 from private.paddle_stack_players p
    where p.session_id = p_session and p.user_id = viewer);
  -- Keep the live board's public viewing window. Participants can revisit their own results later.
  if session.play_date < (now() at time zone 'Asia/Manila')::date
    and now() >= private.paddle_stack_time(session.play_date, session.end_hour + 2)
    and not participated and public.is_club_staff() is not true then
    return null;
  end if;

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

  return jsonb_build_object('session_id', p_session, 'play_date', session.play_date,
    'start_hour', session.start_hour, 'end_hour', session.end_hour,
    'finalized_at', finished_at, 'rankings', rankings, 'champions', champions);
end;
$$;

create function public.paddle_stack_set_kudos(
  p_session uuid, p_player uuid, p_finalized_at timestamptz, p_given boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  session private.paddle_stack_sessions%rowtype;
  finished_at timestamptz;
begin
  if viewer is null or not exists (select 1 from private.paddle_stack_players p
    where p.session_id = p_session and p.user_id = viewer) then
    raise exception 'Paddle Stack: Only players checked into this session can give kudos.';
  end if;
  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if not found then raise exception 'Paddle Stack: This session is unavailable.'; end if;
  finished_at := private.paddle_stack_finalized_at(session);
  if finished_at is null or finished_at is distinct from p_finalized_at then
    raise exception 'Paddle Stack: Session results changed. Refresh to see the latest rankings.';
  end if;

  if p_given is null or not exists (
    select 1 from jsonb_array_elements(private.paddle_stack_rankings(p_session)->'players') as ranked(player)
    join private.paddle_stack_players p on p.id = p_player and p.id = (ranked.player->>'id')::uuid
    where ranked.player->>'rank' = '1' and p.user_id is distinct from viewer
  ) then
    raise exception 'Paddle Stack: Choose another player who finished in first place.';
  end if;

  if p_given then
    insert into private.paddle_stack_kudos(player_id, finalized_at, giver_id)
      values (p_player, finished_at, viewer) on conflict do nothing;
  else
    delete from private.paddle_stack_kudos k
      where k.player_id = p_player and k.finalized_at = finished_at and k.giver_id = viewer;
  end if;

  return jsonb_build_object('given', p_given, 'kudos', (
    select count(*) from private.paddle_stack_kudos k
    where k.player_id = p_player and k.finalized_at = finished_at
  ));
end;
$$;

create function private.paddle_stack_my_final_sessions()
returns table (session_id uuid, play_date date, start_hour int, end_hour int, player_id uuid)
language sql stable set search_path = '' as $$
  select s.id, s.play_date, s.start_hour, s.end_hour, p.id
  from private.paddle_stack_players p
  join private.paddle_stack_sessions s on s.id = p.session_id
  where p.user_id = (select auth.uid()) and private.paddle_stack_finalized_at(s) is not null
    and exists (select 1 from private.paddle_stack_games g
      where g.session_id = s.id and g.finished_at is not null and cardinality(g.points) > 0);
$$;

create function public.paddle_stack_my_recognition(p_include_titles boolean default true)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  latest jsonb;
  titles jsonb := '[]'::jsonb;
begin
  select to_jsonb(s) - 'player_id' into latest
  from private.paddle_stack_my_final_sessions() s
  order by s.play_date desc, s.start_hour desc, s.session_id
  limit 1;

  if p_include_titles then
    select coalesce(jsonb_agg(to_jsonb(title) order by title.play_date desc, title.start_hour desc, title.session_id), '[]'::jsonb)
    into titles
    from (
      select s.session_id, s.play_date, s.start_hour, s.end_hour
      from private.paddle_stack_my_final_sessions() s
      where exists (
        select 1 from jsonb_array_elements(private.paddle_stack_rankings(s.session_id)->'players') as ranked(player)
        where ranked.player->>'rank' = '1' and ranked.player->>'id' = s.player_id::text
      )
      order by s.play_date desc, s.start_hour desc, s.session_id
      limit 6
    ) title;
  end if;

  return jsonb_build_object('latest_session', latest, 'titles', titles);
end;
$$;

revoke all on function private.paddle_stack_my_final_sessions(),
  private.paddle_stack_finalized_at(private.paddle_stack_sessions),
  public.paddle_stack_final_results(uuid),
  public.paddle_stack_set_kudos(uuid, uuid, timestamptz, boolean),
  public.paddle_stack_my_recognition(boolean) from public, anon, authenticated;
grant execute on function public.paddle_stack_final_results(uuid) to anon, authenticated;
grant execute on function public.paddle_stack_set_kudos(uuid, uuid, timestamptz, boolean),
  public.paddle_stack_my_recognition(boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
