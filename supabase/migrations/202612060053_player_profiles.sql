begin;

create table public.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default '' check (char_length(nickname) <= 24),
  bio text not null default '' check (char_length(bio) <= 120),
  skill_level text check (skill_level in ('beginner', 'intermediate', 'advanced')),
  playing_hand text check (playing_hand in ('left', 'right')),
  avatar_data text check (
    char_length(avatar_data) <= 98304
    and avatar_data ~ '^data:image/webp;base64,[A-Za-z0-9+/]+={0,2}$'
  )
);

alter table public.player_profiles enable row level security;
revoke all on public.player_profiles from public, anon, authenticated;
grant select, insert, update on public.player_profiles to authenticated;

create policy "Players read their own profile" on public.player_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Players create their own profile" on public.player_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Players update their own profile" on public.player_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

notify pgrst, 'reload schema';
commit;
