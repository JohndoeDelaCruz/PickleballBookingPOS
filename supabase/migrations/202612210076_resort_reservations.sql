begin;

-- A private resort has one shared property. Local timestamps preserve the
-- actual stay window, including overnight packages. Court availability is
-- closed for the entire Philippine calendar day of each active stay.
create table public.resort_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 80),
  description text not null default '' check (length(description) <= 1800),
  active boolean not null default true,
  weekdays int[] not null default array[1,2,3,4,5,6,7] check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]),
  start_hour int not null check (start_hour between 0 and 23),
  duration int not null check (duration between 1 and 24),
  price_cents int not null check (price_cents between 100 and 100000000),
  included_guests int not null check (included_guests between 1 and 500),
  max_guests int not null check (max_guests between included_guests and 500),
  extra_guest_cents int not null check (extra_guest_cents between 0 and 10000000),
  extra_hour_cents int not null check (extra_hour_cents between 0 and 10000000),
  max_extra_hours int not null default 0 check (max_extra_hours between 0 and 12),
  gas_stove_cents int not null default 0 check (gas_stove_cents between 0 and 10000000),
  deposit_percent int not null default 50 check (deposit_percent between 1 and 100),
  revision int not null default 0,
  check (price_cents::bigint + (max_guests-included_guests)::bigint*extra_guest_cents + max_extra_hours::bigint*extra_hour_cents + gas_stove_cents <= 2000000000)
);
insert into public.resort_packages(name,description,start_hour,duration,price_cents,included_guests,max_guests,extra_guest_cents,extra_hour_cents,max_extra_hours,gas_stove_cents)
values ('Day tour','Private resort access, master room, barkada room, kitchen and lounge, bar area, pool, kubo, videoke, billiards and Wi-Fi.',7,10,1100000,25,25,10000,100000,4,50000),
       ('Overnight','Private overnight stay with master room, barkada room, kitchen and lounge, bar area, pool, kubo, videoke, billiards and Wi-Fi.',19,12,1300000,25,25,10000,100000,4,50000);

create table public.resort_settings (
  id boolean primary key default true check (id),
  booking_enabled boolean not null default false,
  guest_court_day_rate numeric(10,2) not null default 150 check (guest_court_day_rate > 0),
  guest_court_evening_rate numeric(10,2) not null default 200 check (guest_court_evening_rate > 0),
  evening_start_hour int not null default 18 check (evening_start_hour between 0 and 23),
  court_open_hour int not null default 7 check (court_open_hour between 0 and 23),
  court_close_hour int not null default 22 check (court_close_hour between 1 and 24 and court_close_hour > court_open_hour),
  revision int not null default 0
);
insert into public.resort_settings(id) values (true);

create table public.resort_bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('CA-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
  user_id uuid references auth.users(id) on delete set null,
  package_id uuid not null references public.resort_packages(id),
  package_name text not null,
  start_at timestamp not null,
  end_at timestamp not null check (end_at > start_at and end_at <= start_at + interval '36 hours'),
  guest_count int not null check (guest_count between 1 and 500),
  extra_hours int not null check (extra_hours between 0 and 12),
  gas_stove boolean not null default false,
  package_cents int not null check (package_cents > 0),
  extra_guest_total_cents int not null check (extra_guest_total_cents >= 0),
  extra_hour_total_cents int not null check (extra_hour_total_cents >= 0),
  gas_stove_total_cents int not null check (gas_stove_total_cents >= 0),
  total_cents int generated always as (package_cents + extra_guest_total_cents + extra_hour_total_cents + gas_stove_total_cents) stored,
  initial_payment_cents int not null check (initial_payment_cents > 0),
  paid_cents int not null default 0 check (paid_cents >= 0),
  status text not null default 'awaiting_payment' check (status in ('awaiting_payment','awaiting_verification','confirmed','cancelled','expired','no_show')),
  hold_expires_at timestamptz,
  payment_reference text,
  customer_name text not null check (length(btrim(customer_name)) between 2 and 100),
  customer_phone text not null,
  created_at timestamptz not null default now(),
  check (initial_payment_cents <= total_cents and paid_cents <= total_cents),
  exclude using gist (tsrange(start_at,end_at,'[)') with &&) where (status in ('awaiting_payment','awaiting_verification','confirmed'))
);
create index resort_bookings_user_date on public.resort_bookings(user_id,start_at);
create index resort_bookings_dates on public.resort_bookings(start_at,end_at);
create unique index resort_payment_reference_once on public.resort_bookings(lower(regexp_replace(payment_reference,'[^a-zA-Z0-9]','','g'))) where payment_reference is not null;
alter table public.bookings add column resort_booking_id uuid references public.resort_bookings(id), add column no_show_at timestamptz;
alter table public.venue_settings add column equipment_rental_hourly boolean not null default false;

alter table public.resort_packages enable row level security;
alter table public.resort_settings enable row level security;
alter table public.resort_bookings enable row level security;
revoke all on public.resort_packages,public.resort_settings,public.resort_bookings from anon,authenticated;
grant select on public.resort_packages,public.resort_settings to anon,authenticated;
grant select on public.resort_bookings to authenticated;
create policy resort_packages_public_read on public.resort_packages for select to anon using (active);
create policy resort_packages_read on public.resort_packages for select to authenticated using (active or (select public.is_staff()));
create policy resort_settings_read on public.resort_settings for select using (true);
create policy resort_bookings_read on public.resort_bookings for select to authenticated using (user_id=(select auth.uid()) or (select public.is_club_staff()));
create policy resort_guest_courts_staff_read on public.bookings for select to authenticated using (resort_booking_id is not null and (select public.is_club_staff()));

create function private.resort_day_reserved(p_date date) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.resort_bookings r
    where r.start_at < p_date + interval '1 day' and r.end_at > p_date::timestamp
      and (r.status in ('awaiting_verification','confirmed') or (r.status='awaiting_payment' and r.hold_expires_at>now())));
$$;
create function public.is_resort_day_reserved(p_date date) returns boolean
language sql stable security definer set search_path='' as $$select private.resort_day_reserved(p_date);$$;

create or replace function public.expire_unpaid_holds() returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.bookings set status='expired' where status='awaiting_payment' and hold_expires_at<=now();
  update public.resort_bookings set status='expired' where status='awaiting_payment' and hold_expires_at<=now();
end;$$;

-- Match the existing court/open-play session advisory locks. Lock every day
-- touched by a stay in chronological order, then reject existing public play.
create function private.guard_resort_reservation() returns trigger
language plpgsql security definer set search_path='' as $$
declare d date;
begin
  if new.status not in ('awaiting_payment','awaiting_verification','confirmed') then return new; end if;
  if tg_op='UPDATE' and old.status in ('awaiting_payment','awaiting_verification','confirmed')
    and row(old.start_at,old.end_at) is not distinct from row(new.start_at,new.end_at) then return new; end if;
  for d in select generate_series(new.start_at::date,(new.end_at - interval '1 microsecond')::date,interval '1 day')::date loop
    perform pg_advisory_xact_lock(hashtextextended('rally-session:'||d::text,0));
    if exists(select 1 from public.bookings b where b.booking_date=d and b.resort_booking_id is null
      and (b.status in ('confirmed','awaiting_verification') or (b.status='awaiting_payment' and b.hold_expires_at>now()))) then
      raise exception 'Booking: That day already has public court reservations. Choose another resort date.';
    end if;
    if exists(select 1 from private.paddle_stack_sessions s where s.play_date=d and s.closed_at is null) then
      raise exception 'Booking: Close the active open-play session before reserving the resort.';
    end if;
  end loop;
  return new;
end;$$;
create trigger resort_booking_availability before insert or update on public.resort_bookings for each row execute function private.guard_resort_reservation();

create function private.guard_resort_court_access() returns trigger
language plpgsql security definer set search_path='' as $$
declare r public.resort_bookings%rowtype; t timestamp; finish timestamp;
begin
  if new.status not in ('awaiting_payment','awaiting_verification','confirmed','blocked') then return new; end if;
  if tg_op='UPDATE' and old.status in ('awaiting_payment','awaiting_verification','confirmed','blocked')
    and row(old.resort_booking_id,old.booking_date,old.start_hour,old.duration,old.user_id,old.court_id,old.booking_type)
       is not distinct from row(new.resort_booking_id,new.booking_date,new.start_hour,new.duration,new.user_id,new.court_id,new.booking_type) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('rally-session:'||new.booking_date::text,0));
  if new.resort_booking_id is null then
    if new.status <> 'blocked' and private.resort_day_reserved(new.booking_date) then
      raise exception 'Booking: This day is reserved for resort guests.';
    end if;
    return new;
  end if;
  select * into r from public.resort_bookings where id=new.resort_booking_id;
  t:=new.booking_date+make_interval(hours=>new.start_hour); finish:=t+make_interval(hours=>new.duration);
  if not found or r.status<>'confirmed' or r.user_id is distinct from new.user_id or new.booking_type<>'court'
    or t<r.start_at or finish>r.end_at or new.status='blocked' then
    raise exception 'Booking: Court time must belong to a confirmed resort guest during their stay.';
  end if;
  return new;
end;$$;
-- The existing schedule triggers take the same lock for ordinary bookings.
-- Guest court bookings are priced by the separately configured guest schedule.
create trigger resort_court_access before insert or update on public.bookings for each row execute function private.guard_resort_court_access();
drop trigger enforce_booking_schedule on public.bookings;
create trigger enforce_booking_schedule before insert or update on public.bookings
for each row when (new.resort_booking_id is null and public.uses_legacy_schedule()) execute function public.enforce_booking_schedule();
drop trigger enforce_configured_schedule on public.bookings;
create trigger enforce_configured_schedule before insert or update on public.bookings
for each row when (new.resort_booking_id is null and not public.uses_legacy_schedule()) execute function public.enforce_configured_schedule();

-- The guest court tariff is distinct from public-court membership discounts.
do $$declare definition text; begin
  definition:=pg_get_functiondef('private.price_online_member_booking()'::regprocedure);
  execute replace(definition,'if new.user_id is distinct from auth.uid() then return new; end if;',
    'if new.resort_booking_id is not null or new.user_id is distinct from auth.uid() then return new; end if;');
end;$$;

create or replace function public.get_availability(p_date date)
returns table(court_id smallint,start_hour smallint,duration smallint,status text)
language plpgsql security definer set search_path='' as $$
begin
  if p_date is null or p_date not between (now() at time zone 'Asia/Manila')::date and (now() at time zone 'Asia/Manila')::date+30 then
    raise exception 'Booking: Choose a date within the next 30 days.'; end if;
  perform public.expire_unpaid_holds();
  if private.resort_day_reserved(p_date) then
    return query select c.id,0::smallint,24::smallint,'blocked'::text from public.courts c where c.active;
  else
    return query select b.court_id,b.start_hour,b.duration,b.status from public.bookings b
      where b.booking_date=p_date and b.status in ('awaiting_payment','awaiting_verification','confirmed','blocked');
  end if;
end;$$;

-- Extend the existing session availability query while retaining its live board
-- and capacity logic. The original function is no longer executable publicly.
alter function public.get_open_play_sessions(date) rename to get_open_play_sessions_before_resort;
revoke all on function public.get_open_play_sessions_before_resort(date) from public,anon,authenticated;
create function public.get_open_play_sessions(p_date date)
returns table(enabled boolean,start_hour int,end_hour int,price numeric,capacity int,players int,remaining int,conflict boolean,live_board_id uuid)
language sql security definer set search_path='' as $$
  select s.enabled,s.start_hour,s.end_hour,s.price,s.capacity,s.players,s.remaining,
    s.conflict or private.resort_day_reserved(p_date),case when private.resort_day_reserved(p_date) then null else s.live_board_id end
  from public.get_open_play_sessions_before_resort(p_date) s;
$$;

create function public.get_resort_availability(p_date date,p_extra_hours int default 0)
returns table(package_id uuid,available boolean)
language sql stable security definer set search_path='' as $$
  select p.id, p_date between (now() at time zone 'Asia/Manila')::date and (now() at time zone 'Asia/Manila')::date+30
    and p_date+make_interval(hours=>p.start_hour)>now() at time zone 'Asia/Manila'
    and extract(isodow from p_date)::int = any(p.weekdays) and p_extra_hours between 0 and p.max_extra_hours
    and not exists(select 1 from public.resort_bookings r
      where r.start_at < p_date+make_interval(hours=>p.start_hour+p.duration+p_extra_hours)
        and r.end_at>p_date+make_interval(hours=>p.start_hour)
        and (r.status in ('awaiting_verification','confirmed') or (r.status='awaiting_payment' and r.hold_expires_at>now())))
    and not exists(select 1 from public.bookings b where b.resort_booking_id is null
      and b.booking_date between p_date and (p_date+make_interval(hours=>p.start_hour+p.duration+p_extra_hours)-interval '1 microsecond')::date
      and (b.status in ('awaiting_verification','confirmed') or (b.status='awaiting_payment' and b.hold_expires_at>now())))
    and not exists(select 1 from private.paddle_stack_sessions s where s.closed_at is null and s.play_date between p_date and (p_date+make_interval(hours=>p.start_hour+p.duration+p_extra_hours)-interval '1 microsecond')::date)
  from public.resort_packages p where p.active;
$$;

create function public.reserve_resort(p_package uuid,p_date date,p_guests int,p_extra_hours int,p_gas boolean,p_name text,p_phone text,p_full_payment boolean,p_expected_total_cents int,p_staff_method text default null,p_reference text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.resort_packages%rowtype; v public.venue_settings%rowtype; uid uuid:=auth.uid(); booking_id uuid; total int; guest_extra int; hour_extra int; gas_extra int; t timestamp; r public.resort_bookings%rowtype; sale_id uuid; shift_id uuid;
begin
  if uid is null then raise exception 'Booking: Please sign in before reserving.'; end if;
  if p_staff_method is not null then
    perform private.pos_require_staff();
    if p_staff_method not in ('cash','gcash') then raise exception 'Booking: Choose cash or GCash.'; end if;
    if p_staff_method='cash' then shift_id:=private.pos_open_shift_lock(); else perform private.pos_check_reference(p_reference,null); end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  perform public.expire_unpaid_holds();
  select * into v from public.venue_settings where id for share;
  if p_staff_method is null and (not (select booking_enabled from public.resort_settings where id) or v.gcash_name='' or v.gcash_qr_url not like 'https://%') then raise exception 'Booking: Resort reservations are not open yet.'; end if;
  select * into p from public.resort_packages where id=p_package and active for share;
  if not found or p_date is null or p_date not between (now() at time zone 'Asia/Manila')::date and (now() at time zone 'Asia/Manila')::date+30
    or extract(isodow from p_date)::int <> all(p.weekdays) or p_guests is null or p_guests not between 1 and p.max_guests
    or p_extra_hours is null or p_extra_hours not between 0 and p.max_extra_hours or p_gas is null or p_full_payment is null then
    raise exception 'Booking: Choose a valid resort package, date and guest count.';
  end if;
  t:=p_date+make_interval(hours=>p.start_hour);
  if t<=now() at time zone 'Asia/Manila' or p_name is null or length(btrim(p_name)) not between 2 and 100 or p_phone is null or p_phone !~ '^(\+63|0)9[0-9]{9}$' then
    raise exception 'Booking: Enter your name, valid Philippine mobile number and a future date.';
  end if;
  if p_staff_method is null and (select count(*) from public.resort_bookings where user_id=uid and status in ('awaiting_payment','awaiting_verification')) >= 2 then
    raise exception 'Booking: Complete or cancel an existing pending resort reservation first.';
  end if;
  guest_extra:=greatest(0,p_guests-p.included_guests)*p.extra_guest_cents;
  hour_extra:=p_extra_hours*p.extra_hour_cents; gas_extra:=case when p_gas then p.gas_stove_cents else 0 end;
  total:=p.price_cents+guest_extra+hour_extra+gas_extra;
  if total is distinct from p_expected_total_cents then raise exception 'Booking: Resort pricing changed. Refresh and review the updated total.'; end if;
  insert into public.resort_bookings(user_id,package_id,package_name,start_at,end_at,guest_count,extra_hours,gas_stove,package_cents,extra_guest_total_cents,extra_hour_total_cents,gas_stove_total_cents,initial_payment_cents,hold_expires_at,customer_name,customer_phone)
  values(case when p_staff_method is null then uid else null end,p.id,p.name,t,t+make_interval(hours=>p.duration+p_extra_hours),p_guests,p_extra_hours,p_gas,p.price_cents,guest_extra,hour_extra,gas_extra,
    case when p_full_payment then total else ceil(total::numeric*p.deposit_percent/100)::int end,
    least(now()+make_interval(mins=>v.hold_minutes),t at time zone 'Asia/Manila'),btrim(p_name),p_phone) returning id into booking_id;
  if p_staff_method is not null then
    select * into r from public.resort_bookings where id=booking_id;
    insert into public.pos_sales(kind,resort_booking_id,customer_name,total_cents,cashier_id,paid_cents)
      values('resort',r.id,r.customer_name,r.total_cents,auth.uid(),r.initial_payment_cents) returning id into sale_id;
    insert into public.pos_sale_items(sale_id,name,quantity,price_cents,cost_cents) values(sale_id,r.reference||' · '||r.package_name,1,r.total_cents,0);
    insert into public.pos_payments(sale_id,amount_cents,method,reference,shift_id,actor_id)
      values(sale_id,r.initial_payment_cents,p_staff_method,case when p_staff_method='gcash' then btrim(p_reference) else null end,shift_id,auth.uid());
    update public.resort_bookings set status='confirmed',paid_cents=initial_payment_cents,payment_reference=case when p_staff_method='gcash' then btrim(p_reference) else null end where id=booking_id;
    insert into public.pos_audit(actor_id,action,entity_id,detail) values(auth.uid(),'resort.walk_in',r.id,jsonb_build_object('reference',r.reference));
  end if;
  return booking_id;
exception when exclusion_violation then raise exception 'Booking: The resort was just reserved. Choose another package or date.';
end;$$;

-- Reserve payment references across court, membership, POS and resort flows.
do $$declare definition text; marker text:='then raise exception ''POS: This GCash reference is already recorded or submitted.'''; begin
  definition:=pg_get_functiondef('private.pos_check_reference(text,uuid)'::regprocedure);
  if strpos(definition,marker)=0 then raise exception 'Expected payment reference guard.'; end if;
  execute replace(definition,marker,'or exists(select 1 from public.resort_bookings where lower(regexp_replace(payment_reference,''[^a-zA-Z0-9]'','''',''g''))=normalized) '||marker);
end;$$;

create function public.submit_resort_payment(p_booking uuid,p_reference text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.resort_bookings%rowtype;
begin
  select * into r from public.resort_bookings where id=p_booking and user_id=auth.uid() for update;
  if not found or r.status<>'awaiting_payment' or r.hold_expires_at<=now() then raise exception 'Booking: This resort reservation is no longer awaiting payment.'; end if;
  perform private.pos_check_reference(p_reference,null);
  update public.resort_bookings set payment_reference=btrim(p_reference),status='awaiting_verification' where id=r.id;
end;$$;

create function public.cancel_resort_booking(p_booking uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.resort_bookings set status='cancelled' where id=p_booking and user_id=auth.uid() and status='awaiting_payment';
  if not found then raise exception 'Booking: Only unpaid resort reservations can be cancelled online.'; end if;
end;$$;

-- Resort collections use normal POS sales/payments and receipt/report totals.
alter table public.pos_sales add column resort_booking_id uuid unique references public.resort_bookings(id);
alter table public.pos_sales drop constraint pos_sales_kind_check,
  add constraint pos_sales_kind_check check(kind in ('booking','retail','membership','resort')),
  add constraint pos_resort_link check ((kind='resort') = (resort_booking_id is not null));

create function public.staff_resort_action(p_booking uuid,p_action text,p_reference text default '',p_method text default 'gcash') returns void
language plpgsql security definer set search_path='' as $$
declare r public.resort_bookings%rowtype; s public.pos_sales%rowtype; sid uuid; amount int;
begin
  perform private.pos_require_staff(p_action in ('verify','cancel','no_show','reject'));
  if p_action='balance' and p_method='cash' then sid:=private.pos_open_shift_lock(); end if;
  select * into r from public.resort_bookings where id=p_booking for update;
  if not found then raise exception 'Booking: Resort reservation not found.'; end if;
  if p_action in ('cancel','no_show','reject') then
    if r.status not in ('awaiting_payment','awaiting_verification','confirmed') or (p_action='no_show' and (r.status<>'confirmed' or r.start_at>now() at time zone 'Asia/Manila'))
      or (p_action='reject' and r.status<>'awaiting_verification') then raise exception 'Booking: This action is unavailable for the resort reservation.'; end if;
    if exists(select 1 from public.bookings where resort_booking_id=r.id and status in ('awaiting_payment','awaiting_verification','confirmed') and (booking_date+make_interval(hours=>start_hour+duration))>now() at time zone 'Asia/Manila') then
      raise exception 'Booking: Resolve the guest’s linked court bookings before closing the resort reservation.'; end if;
    update public.resort_bookings set status=case when p_action='no_show' then 'no_show' else 'cancelled' end where id=r.id;
  elsif p_action='verify' then
    if r.status<>'awaiting_verification' or r.payment_reference is null then raise exception 'Booking: No resort payment is awaiting verification.'; end if;
    insert into public.pos_sales(kind,resort_booking_id,customer_name,total_cents,cashier_id)
      values('resort',r.id,r.customer_name,r.total_cents,auth.uid()) returning * into s;
    insert into public.pos_sale_items(sale_id,name,quantity,price_cents,cost_cents) values(s.id,r.reference||' · '||r.package_name,1,r.total_cents,0);
    insert into public.pos_payments(sale_id,amount_cents,method,reference,actor_id) values(s.id,r.initial_payment_cents,'gcash',r.payment_reference,auth.uid());
    update public.pos_sales set paid_cents=r.initial_payment_cents where id=s.id;
    update public.resort_bookings set paid_cents=r.initial_payment_cents,status='confirmed' where id=r.id;
  elsif p_action='balance' then
    if r.status<>'confirmed' or r.paid_cents>=r.total_cents or p_method not in ('cash','gcash') then raise exception 'Booking: No collectible resort balance.'; end if;
    if p_method='gcash' then perform private.pos_check_reference(p_reference,null); end if;
    select * into s from public.pos_sales where resort_booking_id=r.id and status='completed' for update;
    if not found then raise exception 'Booking: Resort sale could not be found.'; end if;
    amount:=r.total_cents-r.paid_cents;
    insert into public.pos_payments(sale_id,amount_cents,method,reference,shift_id,actor_id) values(s.id,amount,p_method,case when p_method='gcash' then btrim(p_reference) else null end,sid,auth.uid());
    update public.pos_sales set paid_cents=total_cents where id=s.id;
    update public.resort_bookings set paid_cents=total_cents where id=r.id;
  else raise exception 'Booking: Choose a valid resort reservation action.'; end if;
  insert into public.pos_audit(actor_id,action,entity_id,detail) values(auth.uid(),'resort.'||p_action,r.id,jsonb_build_object('reference',r.reference));
end;$$;

-- A POS refund must also release the resort reservation. Linked upcoming
-- guest court bookings must be resolved first, just as with cancellation.
create function private.sync_resort_refund() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.resort_booking_id is null or new.status<>'refunded' or old.status='refunded' then return new; end if;
  if exists(select 1 from public.bookings where resort_booking_id=new.resort_booking_id and status in ('awaiting_payment','awaiting_verification','confirmed') and booking_date+make_interval(hours=>start_hour+duration)>now() at time zone 'Asia/Manila') then
    raise exception 'Booking: Resolve linked guest court reservations before refunding the resort.';
  end if;
  update public.resort_bookings set status='cancelled',paid_cents=0 where id=new.resort_booking_id;
  return new;
end;$$;
create trigger sync_resort_refund after update on public.pos_sales for each row execute function private.sync_resort_refund();

create function public.save_resort_package(p_package jsonb,p_revision int default null) returns public.resort_packages
language plpgsql security definer set search_path='' as $$
declare p public.resort_packages%rowtype; saved public.resort_packages%rowtype;
begin
  perform private.pos_require_staff(true);
  select * into p from jsonb_populate_record(null::public.resort_packages,p_package);
  if p.id is null then
    insert into public.resort_packages(name,description,active,weekdays,start_hour,duration,price_cents,included_guests,max_guests,extra_guest_cents,extra_hour_cents,max_extra_hours,gas_stove_cents,deposit_percent)
    values(p.name,p.description,p.active,p.weekdays,p.start_hour,p.duration,p.price_cents,p.included_guests,p.max_guests,p.extra_guest_cents,p.extra_hour_cents,p.max_extra_hours,p.gas_stove_cents,p.deposit_percent) returning * into saved;
  else
    update public.resort_packages set name=p.name,description=p.description,active=p.active,weekdays=p.weekdays,start_hour=p.start_hour,duration=p.duration,price_cents=p.price_cents,included_guests=p.included_guests,max_guests=p.max_guests,extra_guest_cents=p.extra_guest_cents,extra_hour_cents=p.extra_hour_cents,max_extra_hours=p.max_extra_hours,gas_stove_cents=p.gas_stove_cents,deposit_percent=p.deposit_percent,revision=revision+1
    where id=p.id and revision=p_revision returning * into saved;
    if not found then raise exception 'Booking: This resort package changed. Reload before saving.'; end if;
  end if;
  return saved;
end;$$;

create function public.save_resort_settings(p_settings jsonb,p_revision int) returns public.resort_settings
language plpgsql security definer set search_path='' as $$
declare p public.resort_settings%rowtype; saved public.resort_settings%rowtype;
begin
  perform private.pos_require_staff(true);
  select * into p from jsonb_populate_record(null::public.resort_settings,p_settings);
  if p.booking_enabled and not exists(select 1 from public.venue_settings where id and gcash_name<>'' and gcash_qr_url like 'https://%') then raise exception 'Booking: Configure a GCash account before opening resort reservations.'; end if;
  update public.resort_settings set booking_enabled=p.booking_enabled,guest_court_day_rate=p.guest_court_day_rate,guest_court_evening_rate=p.guest_court_evening_rate,evening_start_hour=p.evening_start_hour,court_open_hour=p.court_open_hour,court_close_hour=p.court_close_hour,revision=revision+1 where id and revision=p_revision returning * into saved;
  if not found then raise exception 'Booking: Resort settings changed. Reload before saving.'; end if;
  return saved;
end;$$;

create function public.get_resort_guest_court_availability(p_booking uuid,p_date date)
returns table(court_id smallint,start_hour smallint,duration smallint,status text)
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.resort_bookings r where r.id=p_booking and r.status='confirmed' and (r.user_id=auth.uid() or public.is_club_staff()) and r.start_at<p_date+interval '1 day' and r.end_at>p_date::timestamp) then raise exception 'Booking: Choose a day within your confirmed resort stay.'; end if;
  perform public.expire_unpaid_holds();
  return query select b.court_id,b.start_hour,b.duration,b.status from public.bookings b where b.booking_date=p_date and b.status in ('awaiting_payment','awaiting_verification','confirmed','blocked');
end;$$;

create function public.reserve_resort_guest_court(p_booking uuid,p_court int,p_date date,p_start int,p_duration int,p_quantity int,p_expected_total_cents int,p_staff_method text default null,p_reference text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.resort_bookings%rowtype; s public.resort_settings%rowtype; v public.venue_settings%rowtype; base numeric; unit numeric; new_id uuid; t timestamp;
begin
  if auth.uid() is null then raise exception 'Booking: Please sign in before reserving.'; end if;
  if p_staff_method is not null then
    perform private.pos_require_staff();
    if p_staff_method not in ('cash','gcash') then raise exception 'Booking: Choose cash or GCash.'; end if;
    if p_staff_method='cash' then perform private.pos_open_shift_lock(); else perform private.pos_check_reference(p_reference,null); end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  perform public.expire_unpaid_holds();
  select * into r from public.resort_bookings where id=p_booking and status='confirmed' for share;
  if not found or (p_staff_method is null and r.user_id is distinct from auth.uid()) then raise exception 'Booking: Confirmed resort booking is required.'; end if;
  select * into s from public.resort_settings where id for share;
  select * into v from public.venue_settings where id for share;
  if (p_staff_method is null and (v.gcash_name='' or v.gcash_qr_url not like 'https://%')) or p_date is null or p_start is null or p_duration is null or p_duration not between 1 and 4 or p_start<s.court_open_hour or p_start+p_duration>s.court_close_hour or p_quantity is null or p_quantity not between 0 and v.private_court_capacity or not exists(select 1 from public.courts where id=p_court and active) then raise exception 'Booking: Choose a valid guest court time and equipment quantity.'; end if;
  if p_staff_method is null and (select count(*) from public.bookings where user_id=auth.uid() and status in ('awaiting_payment','awaiting_verification'))>=2 then
    raise exception 'Booking: Complete or cancel an existing pending court reservation first.';
  end if;
  t:=p_date+make_interval(hours=>p_start);
  if t<r.start_at or t+make_interval(hours=>p_duration)>r.end_at or t<=now() at time zone 'Asia/Manila' then raise exception 'Booking: Choose a future court time during the resort stay.'; end if;
  select sum(case when h<s.evening_start_hour then s.guest_court_day_rate else s.guest_court_evening_rate end) into base from generate_series(p_start,p_start+p_duration-1) h;
  unit:=v.equipment_rental_price*case when v.equipment_rental_hourly then p_duration else 1 end;
  if round((base+unit*p_quantity)*100)::int is distinct from p_expected_total_cents then raise exception 'Booking: Court pricing changed. Refresh and review the total.'; end if;
  insert into public.bookings(user_id,court_id,booking_type,resort_booking_id,booking_date,start_hour,duration,participant_count,total_amount,payment_option,status,hold_expires_at,customer_name,customer_phone,equipment_rental,equipment_amount)
    values(r.user_id,p_court,'court',r.id,p_date,p_start,p_duration,1,base+case when p_quantity>0 then unit else 0 end,'full','awaiting_payment',least(now()+make_interval(mins=>v.hold_minutes),t at time zone 'Asia/Manila'),r.customer_name,r.customer_phone,p_quantity>0,case when p_quantity>0 then unit else 0 end) returning id into new_id;
  if p_quantity>1 then update public.bookings set total_amount=base+unit*p_quantity,equipment_amount=unit*p_quantity,equipment_quantity=p_quantity where id=new_id; end if;
  if p_staff_method is not null then
    insert into public.booking_finance(booking_id,payment_method,updated_by) values(new_id,p_staff_method,auth.uid()) on conflict (booking_id) do update set payment_method=excluded.payment_method,updated_by=excluded.updated_by,updated_at=now();
    update public.bookings set status='confirmed',paid_amount=total_amount,account_linked_walk_in=(user_id is not null),
      payment_reference=case when p_staff_method='gcash' then btrim(p_reference) else null end where id=new_id;
  end if;
  return new_id;
exception when exclusion_violation then raise exception 'Booking: This court time was just reserved.';
end;$$;

drop function public.pos_reservations(date);
create function public.pos_reservations(p_date date)
returns table(id uuid,reference text,customer_name text,booking_date date,start_hour smallint,duration smallint,
 court_id smallint,booking_type text,status text,total_amount numeric,paid_amount numeric,
 initial_payment_amount numeric,payment_reference text,payment_option text,no_show_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 perform private.pos_require_staff();
 if p_date is null or p_date not between date '2000-01-01' and date '2100-12-31' then raise exception 'POS: Choose a valid reservation date.'; end if;
 perform public.expire_unpaid_holds();
 return query select b.id,b.reference,b.customer_name,b.booking_date,b.start_hour,b.duration,b.court_id,b.booking_type,b.status,b.total_amount,b.paid_amount,b.initial_payment_amount,b.payment_reference,b.payment_option,b.no_show_at
 from public.bookings b where b.booking_date between p_date and p_date+30 order by b.booking_date,b.start_hour,b.id;
end;$$;
revoke all on function public.pos_reservations(date) from public,anon,authenticated;
grant execute on function public.pos_reservations(date) to authenticated;

create function public.staff_mark_booking_no_show(p_booking uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings%rowtype;
begin
  perform private.pos_require_staff(true);
  select * into b from public.bookings where id=p_booking for update;
  if not found or b.status<>'confirmed' or b.booking_date+make_interval(hours=>b.start_hour)>now() at time zone 'Asia/Manila' then raise exception 'Booking: Only a confirmed reservation whose start time has passed can be marked as a no-show.'; end if;
  update public.bookings set status='cancelled',no_show_at=now() where id=b.id;
  insert into public.pos_audit(actor_id,action,entity_id,detail) values(auth.uid(),'booking.no_show',b.id,jsonb_build_object('paid_amount',b.paid_amount));
end;$$;

-- Keep legacy per-session equipment prices and snapshots intact. For new
-- reservations the configurable hourly flag changes the per-set unit amount.
do $$declare definition text; signature regprocedure:='private.reserve_scheduled_booking(boolean,text,date,text,text,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text)'::regprocedure; begin
  definition:=pg_get_functiondef(signature);
  if strpos(definition,'v.equipment_rental_price')=0 then raise exception 'Expected equipment pricing in booking entry point.'; end if;
  execute replace(definition,'v.equipment_rental_price','(v.equipment_rental_price * case when v.equipment_rental_hourly then p_duration else 1 end)');
end;$$;

do $$declare definition text; begin
  definition:=pg_get_functiondef('public.pos_quote_member_walk_in(uuid,date,integer,integer,integer)'::regprocedure);
  execute replace(definition,'venue.equipment_rental_price','(venue.equipment_rental_price * case when venue.equipment_rental_hourly then p_duration else 1 end)');
  definition:=pg_get_functiondef('private.quote_member_open_play(uuid,date,integer,integer,integer)'::regprocedure);
  execute replace(definition,'venue.equipment_rental_price','(venue.equipment_rental_price * case when venue.equipment_rental_hourly then session.end_hour-p_start else 1 end)');
  definition:=pg_get_functiondef('public.protect_schedule_config()'::regprocedure);
  execute replace(definition,'from public.bookings where status in','from public.bookings where resort_booking_id is null and status in');
  definition:=pg_get_functiondef('public.pos_refund(uuid,text,text,boolean)'::regprocedure);
  execute replace(definition,'select * into s from public.pos_sales where id=p_sale for update;',
    'perform r.id from public.resort_bookings r join public.pos_sales s2 on s2.resort_booking_id=r.id where s2.id=p_sale for update of r; select * into s from public.pos_sales where id=p_sale for update;');
end;$$;

create function private.guard_resort_paddle_stack() returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('rally-session:'||new.play_date::text,0));
  if private.resort_day_reserved(new.play_date) then raise exception 'Booking: Public open play is closed for a resort stay.'; end if;
  return new;
end;$$;
create trigger resort_paddle_stack_guard before insert on private.paddle_stack_sessions for each row execute function private.guard_resort_paddle_stack();
revoke all on function private.guard_resort_paddle_stack() from public,anon,authenticated;

revoke all on function private.resort_day_reserved(date),private.guard_resort_reservation(),private.guard_resort_court_access(),private.sync_resort_refund() from public,anon,authenticated;
revoke all on function public.is_resort_day_reserved(date),public.get_open_play_sessions(date),public.get_resort_availability(date,int),public.reserve_resort(uuid,date,int,int,boolean,text,text,boolean,int,text,text),public.submit_resort_payment(uuid,text),public.cancel_resort_booking(uuid),public.staff_resort_action(uuid,text,text,text),public.save_resort_package(jsonb,int),public.save_resort_settings(jsonb,int),public.get_resort_guest_court_availability(uuid,date),public.reserve_resort_guest_court(uuid,int,date,int,int,int,int,text,text),public.staff_mark_booking_no_show(uuid) from public,anon,authenticated;
grant execute on function public.is_resort_day_reserved(date),public.get_open_play_sessions(date),public.get_resort_availability(date,int) to anon,authenticated;
grant execute on function public.reserve_resort(uuid,date,int,int,boolean,text,text,boolean,int,text,text),public.submit_resort_payment(uuid,text),public.cancel_resort_booking(uuid),public.staff_resort_action(uuid,text,text,text),public.save_resort_package(jsonb,int),public.save_resort_settings(jsonb,int),public.get_resort_guest_court_availability(uuid,date),public.reserve_resort_guest_court(uuid,int,date,int,int,int,int,text,text),public.staff_mark_booking_no_show(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
