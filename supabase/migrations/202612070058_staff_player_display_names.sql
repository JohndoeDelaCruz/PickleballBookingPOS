begin;

alter table public.player_profiles
  drop constraint player_profiles_nickname_check,
  add constraint player_profiles_nickname_check check (char_length(nickname) <= 100);

create function private.sync_player_account_name()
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
  end if;
  return new;
end;
$$;

revoke all on function private.sync_player_account_name() from public, anon, authenticated;

create trigger sync_player_account_name
  after insert or update of nickname on public.player_profiles
  for each row execute function private.sync_player_account_name();

-- Carry over names players already chose before the profile and account name were synced.
update auth.users u
set raw_user_meta_data = jsonb_set(coalesce(u.raw_user_meta_data, '{}'::jsonb),
  '{full_name}', to_jsonb(profile.updated_name))
from (
  select p.user_id, nullif(btrim(regexp_replace(p.nickname, '[[:space:]]+', ' ', 'g')), '') as updated_name
  from public.player_profiles p
  where not exists (select 1 from public.staff_members s where s.user_id = p.user_id)
) profile
where u.id = profile.user_id and profile.updated_name is not null
  and (u.raw_user_meta_data->>'full_name') is distinct from profile.updated_name;

commit;
