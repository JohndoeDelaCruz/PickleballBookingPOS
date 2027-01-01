begin;

alter table public.resort_packages add column if not exists included_areas jsonb,
  add column if not exists exclusions text not null default '' check (length(exclusions) <= 500);

-- Only initialize known Casa packages once. Respect custom galleries and later edits.
update public.resort_packages
set included_areas = case
  when lower(name) in ('day tour','overnight') and description in (
    'Private resort access, master room, barkada room, kitchen and lounge, bar area, pool, kubo, videoke, billiards and Wi-Fi.',
    'Private overnight stay with master room, barkada room, kitchen and lounge, bar area, pool, kubo, videoke, billiards and Wi-Fi.'
  ) then '[
    {"name":"Master room","path":"/images/casa-master-bedroom.webp"},
    {"name":"Barkada room","path":"/images/casa-barkada-room.webp"},
    {"name":"Kitchen and lounge","path":"/images/casa-dining-kitchen.webp"},
    {"name":"Pool","path":"/images/casa-poolside.webp"},
    {"name":"Recreation area","path":"/images/casa-recreation.webp"},
    {"name":"Kubo","path":null}]'::jsonb
  when name ~* '^(Day tour|Overnight) [–—-] Lounge & Pool$'
    and lower(trim(description)) ~ '^lounge with dining (and|&) kitchen, bar area, pool, kubo[.]?$'
  then '[{"name":"Lounge and kitchen","path":"/images/casa-dining-kitchen.webp"},
    {"name":"Pool","path":"/images/casa-poolside.webp"},{"name":"Kubo","path":null}]'::jsonb
  when name ~* '^(Day tour|Overnight) [–—-] Pool & Kubo$'
  then '[{"name":"Pool","path":"/images/casa-poolside.webp"},{"name":"Kubo","path":null}]'::jsonb
  else '[]'::jsonb end
where included_areas is null and exists (select 1 from public.resort_gallery where id and photos is null);
update public.resort_packages set included_areas = '[]' where included_areas is null;
alter table public.resort_packages alter column included_areas set default '[]'::jsonb,
  alter column included_areas set not null;
-- Historical stays have no reliable inclusion data. Only snapshot new bookings.
alter table public.resort_bookings add column if not exists included_areas jsonb,
  add column if not exists package_description text,
  add column if not exists exclusions text;

create or replace function private.snapshot_resort_inclusions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select p.included_areas, p.description, p.exclusions into new.included_areas, new.package_description, new.exclusions
    from public.resort_packages p where p.id = new.package_id for share;
  return new;
end;
$$;
revoke all on function private.snapshot_resort_inclusions() from public, anon, authenticated;
drop trigger if exists snapshot_resort_inclusions on public.resort_bookings;
create trigger snapshot_resort_inclusions before insert on public.resort_bookings
  for each row execute function private.snapshot_resort_inclusions();

-- Gallery cleanup must retain images used by a package or a guest's saved itinerary.
create or replace function private.resort_photo_in_use(photo_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.resort_packages where included_areas @> jsonb_build_array(jsonb_build_object('path',photo_path)))
      or exists (select 1 from public.resort_bookings where included_areas @> jsonb_build_array(jsonb_build_object('path',photo_path)));
$$;
revoke all on function private.resort_photo_in_use(text) from public, anon;
grant execute on function private.resort_photo_in_use(text) to authenticated;
drop policy if exists "Preserve package and stay photos" on storage.objects;
create policy "Preserve package and stay photos" on storage.objects as restrictive for delete to authenticated
using (bucket_id <> 'resort-gallery' or not private.resort_photo_in_use(name));

create or replace function public.save_resort_package(p_package jsonb, p_revision int default null)
returns public.resort_packages language plpgsql security definer set search_path = '' as $$
declare
  p public.resort_packages%rowtype;
  saved public.resort_packages%rowtype;
  gallery jsonb;
  previous jsonb;
  old_exclusions text;
  area jsonb;
  photo text;
  selected_photos text[] := '{}';
begin
  perform private.pos_require_staff(true);
  select * into p from jsonb_populate_record(null::public.resort_packages,p_package);
  select photos into gallery from public.resort_gallery where id for share;
  select included_areas,exclusions into previous,old_exclusions from public.resort_packages where id=p.id;
  p.exclusions := btrim(coalesce(p.exclusions,old_exclusions,''));
  p.included_areas := coalesce(p.included_areas, previous, '[]'::jsonb);
  if jsonb_typeof(p.included_areas) <> 'array' or jsonb_array_length(p.included_areas) > 24 then
    raise exception 'Booking: Choose up to 24 included areas.';
  end if;
  for area in select value from jsonb_array_elements(p.included_areas) loop
    if jsonb_typeof(area->'name') is distinct from 'string' or length(btrim(area->>'name')) not between 1 and 80
      or jsonb_typeof(area->'path') not in ('string','null')
      or jsonb_typeof(area->'caption') <> 'string' or length(area->>'caption') > 160 then
      raise exception 'Booking: Check the area names and photos.';
    end if;
    photo := area->>'path';
    if photo = any(selected_photos) then
      raise exception 'Booking: Choose each photo only once.';
    end if;
    if photo is not null then selected_photos := array_append(selected_photos, photo); end if;
    if photo is not null and not (
      coalesce(previous @> jsonb_build_array(jsonb_build_object('path',photo)),false)
      or coalesce(gallery @> jsonb_build_array(jsonb_build_object('path',photo)),false)
      or (gallery is null and photo in ('/images/casa-poolside.webp','/images/casa-master-bedroom.webp',
        '/images/casa-recreation.webp','/images/casa-court-evening.webp','/images/casa-barkada-room.webp',
        '/images/casa-dining-kitchen.webp','/images/casa-court-building.webp'))
    ) then
      raise exception 'Booking: A photo is no longer in the gallery. Reload and choose another photo.';
    end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('name', btrim(item->>'name'), 'path', item->>'path')
    || case when item ? 'caption' then jsonb_build_object('caption',btrim(item->>'caption')) else '{}'::jsonb end order by pos),'[]')
    into p.included_areas from jsonb_array_elements(p.included_areas) with ordinality as entries(item,pos);
  if p.id is null then
    insert into public.resort_packages(name,description,active,weekdays,start_hour,duration,price_cents,
      included_guests,max_guests,extra_guest_cents,extra_hour_cents,max_extra_hours,gas_stove_cents,deposit_percent,included_areas,exclusions)
    values(p.name,p.description,p.active,p.weekdays,p.start_hour,p.duration,p.price_cents,
      p.included_guests,p.max_guests,p.extra_guest_cents,p.extra_hour_cents,p.max_extra_hours,p.gas_stove_cents,p.deposit_percent,p.included_areas,p.exclusions)
    returning * into saved;
  else
    update public.resort_packages set name=p.name, description=p.description, active=p.active, weekdays=p.weekdays,
      start_hour=p.start_hour, duration=p.duration, price_cents=p.price_cents, included_guests=p.included_guests,
      max_guests=p.max_guests, extra_guest_cents=p.extra_guest_cents, extra_hour_cents=p.extra_hour_cents,
      max_extra_hours=p.max_extra_hours, gas_stove_cents=p.gas_stove_cents, deposit_percent=p.deposit_percent,
      included_areas=p.included_areas, exclusions=p.exclusions, revision=revision+1
    where id=p.id and revision=p_revision returning * into saved;
    if not found then raise exception 'Booking: This resort package changed. Reload before saving.'; end if;
  end if;
  return saved;
end;
$$;

-- Share-lock the version the guest reviewed, then use the original reservation transaction.
create or replace function public.reserve_resort_package(p_package uuid,p_revision int,p_date date,p_guests int,
  p_extra_hours int,p_gas boolean,p_name text,p_phone text,p_full_payment boolean,p_expected_total_cents int,
  p_staff_method text default null,p_reference text default null)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  perform 1 from public.resort_packages where id=p_package and revision=p_revision and active for share;
  if not found then raise exception 'Booking: This package changed. Reload and review the package before reserving.'; end if;
  return public.reserve_resort(p_package,p_date,p_guests,p_extra_hours,p_gas,p_name,p_phone,p_full_payment,p_expected_total_cents,p_staff_method,p_reference);
end;
$$;
revoke all on function public.reserve_resort_package(uuid,int,date,int,int,boolean,text,text,boolean,int,text,text) from public, anon, authenticated;
grant execute on function public.reserve_resort_package(uuid,int,date,int,int,boolean,text,text,boolean,int,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
