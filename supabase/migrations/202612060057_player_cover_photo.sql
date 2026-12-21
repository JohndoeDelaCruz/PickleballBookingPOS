begin;

alter table public.player_profiles add column cover_data text check (
  char_length(cover_data) <= 262144
  and cover_data ~ '^data:image/webp;base64,[A-Za-z0-9+/]+={0,2}$'
);

notify pgrst, 'reload schema';
commit;
