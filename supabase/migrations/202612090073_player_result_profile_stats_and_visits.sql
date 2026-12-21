begin;

create table private.player_profile_visits (
  profile_user_id uuid not null references auth.users(id) on delete cascade,
  viewer_user_id uuid not null references auth.users(id) on delete cascade,
  visit_date date not null,
  primary key (profile_user_id, viewer_user_id, visit_date),
  check (profile_user_id <> viewer_user_id)
);
create index player_profile_visits_viewer on private.player_profile_visits(viewer_user_id);
alter table private.player_profile_visits enable row level security;
revoke all on private.player_profile_visits from public, anon, authenticated;

create function private.paddle_stack_visible_result_player(p_session uuid, p_player uuid)
returns table (user_id uuid, display_name text, play_date date)
language sql stable set search_path = '' as $$
  select p.user_id, coalesce(p.result_name, p.name), s.play_date
  from private.paddle_stack_players p
  join private.paddle_stack_sessions s on s.id = p.session_id
  where p.session_id = p_session and p.id = p_player and p.user_id is not null
    and private.paddle_stack_visible_results_at(s, exists (
      select 1 from private.paddle_stack_players viewer
      where viewer.session_id = p_session and viewer.user_id = (select auth.uid())
    )) is not null
    and exists (
      select 1 from private.paddle_stack_finished_matches(s.id) m
      where m.player_id = p.id and m.points_for + m.points_against > 0
    );
$$;

create or replace function public.paddle_stack_result_profile(p_session uuid, p_player uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nickname', coalesce(nullif(btrim(profile.nickname), ''), p.display_name),
    'bio', coalesce(profile.bio, ''),
    'skill_level', profile.skill_level,
    'playing_hand', profile.playing_hand,
    'avatar_data', profile.avatar_data,
    'cover_data', profile.cover_data,
    'session_date', p.play_date,
    'session_record', ranked.player - 'id' - 'name',
    'can_record_visit', coalesce((select auth.uid()) <> p.user_id, false)
  )
  from private.paddle_stack_visible_result_player(p_session, p_player) p
  left join public.player_profiles profile on profile.user_id = p.user_id
  cross join lateral jsonb_array_elements(private.paddle_stack_rankings(p_session)->'players') ranked(player)
  where ranked.player->>'id' = p_player::text;
$$;

create function public.record_player_profile_visit(p_session uuid, p_player uuid)
returns void language sql volatile security definer set search_path = '' as $$
  insert into private.player_profile_visits (profile_user_id, viewer_user_id, visit_date)
  select p.user_id, viewer.id, (now() at time zone 'Asia/Manila')::date
  from (select auth.uid() as id) viewer
  cross join private.paddle_stack_visible_result_player(p_session, p_player) p
  where viewer.id is not null and viewer.id <> p.user_id
  on conflict do nothing;
$$;

create function public.my_player_profile_visit_count()
returns bigint language sql stable security definer set search_path = '' as $$
  select count(*) from private.player_profile_visits v
  where v.profile_user_id = (select auth.uid());
$$;

revoke all on function private.paddle_stack_visible_result_player(uuid, uuid),
  public.record_player_profile_visit(uuid, uuid), public.my_player_profile_visit_count() from public, anon, authenticated;
grant execute on function public.record_player_profile_visit(uuid, uuid), public.my_player_profile_visit_count() to authenticated;

notify pgrst, 'reload schema';
commit;
