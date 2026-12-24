begin;

create table if not exists public.resort_gallery (
  id boolean primary key default true check (id),
  photos jsonb,
  revision integer not null default 0 check (revision >= 0)
);

-- A null gallery uses the built-in resort photos. An empty list hides them.
insert into public.resort_gallery (id) values (true) on conflict (id) do nothing;
alter table public.resort_gallery enable row level security;
revoke all on public.resort_gallery from public, anon, authenticated;
grant select on public.resort_gallery to anon, authenticated;
drop policy if exists "Read published resort gallery" on public.resort_gallery;
create policy "Read published resort gallery" on public.resort_gallery for select to anon, authenticated using (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resort-gallery', 'resort-gallery', true, 524288, array['image/webp', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Managers read resort uploads" on storage.objects;
create policy "Managers read resort uploads" on storage.objects for select to authenticated
using (bucket_id = 'resort-gallery' and (select public.is_staff()));

drop policy if exists "Managers upload resort photos" on storage.objects;
create policy "Managers upload resort photos" on storage.objects for insert to authenticated
with check (
  bucket_id = 'resort-gallery' and (select public.is_staff())
  and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](webp|jpg)$'
);

drop policy if exists "Managers remove unpublished resort uploads" on storage.objects;
create policy "Managers remove unpublished resort uploads" on storage.objects for delete to authenticated
using (
  bucket_id = 'resort-gallery' and (select public.is_staff())
  and not exists (
    select 1 from public.resort_gallery as gallery
    where gallery.photos @> jsonb_build_array(jsonb_build_object('path', storage.objects.name))
  )
);

create or replace function public.save_resort_gallery(p_photos jsonb, p_expected_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  result_revision integer;
begin
  if not public.is_staff() then
    raise exception 'Only owners and managers can edit the gallery.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_photos) is distinct from 'array' then
    raise exception 'Choose a valid gallery.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_photos) > 16 or exists (
    select 1 from jsonb_array_elements(p_photos) as item(photo)
    where jsonb_typeof(photo->'path') is distinct from 'string'
      or jsonb_typeof(photo->'caption') is distinct from 'string'
      or length(photo->>'caption') > 120
      or not (
        (photo->>'path') ~ '^/images/casa-[a-z-]+[.]webp$'
        or (photo->>'path') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](webp|jpg)$'
      )
  ) or exists (
    select 1 from jsonb_array_elements(p_photos) as item(photo)
    group by photo->>'path' having count(*) > 1
  ) then
    raise exception 'Check the gallery photos and captions.' using errcode = '22023';
  end if;

  -- Serialize mutation before checking storage references and writing the ordered list.
  perform 1 from public.resort_gallery where id and revision = p_expected_revision for update;
  if not found then
    raise exception 'The resort gallery has changed.' using errcode = '40001';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_photos) as item(photo)
    where (photo->>'path') !~ '^/images/' and not exists (
      select 1 from storage.objects where bucket_id = 'resort-gallery' and name = photo->>'path'
    )
  ) then
    raise exception 'A gallery photo was not uploaded.' using errcode = '22023';
  end if;

  update public.resort_gallery
    set photos = (
      select coalesce(jsonb_agg(jsonb_build_object('path', photo->>'path', 'caption', btrim(photo->>'caption')) order by position), '[]'::jsonb)
      from jsonb_array_elements(p_photos) with ordinality as item(photo, position)
    ), revision = revision + 1
    where id
    returning revision into result_revision;
  return result_revision;
end;
$$;

revoke all on function public.save_resort_gallery(jsonb, integer) from public, anon, authenticated;
grant execute on function public.save_resort_gallery(jsonb, integer) to authenticated;
notify pgrst, 'reload schema';

commit;
