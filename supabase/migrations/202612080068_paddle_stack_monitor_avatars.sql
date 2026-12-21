begin;

create function public.paddle_stack_monitor_avatars(p_session uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(p.id, profile.avatar_data), '{}'::jsonb)
  from jsonb_array_elements(public.get_paddle_stack(p_session)->'rankings'->'players') as ranked(player)
  join private.paddle_stack_players p on p.session_id = p_session and p.id = (ranked.player->>'id')::uuid
  join public.player_profiles profile on profile.user_id = p.user_id
  where profile.avatar_data is not null;
$$;

revoke all on function public.paddle_stack_monitor_avatars(uuid) from public, anon, authenticated;
grant execute on function public.paddle_stack_monitor_avatars(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
