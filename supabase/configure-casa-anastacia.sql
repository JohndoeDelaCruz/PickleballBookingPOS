-- Run after migration 076 and after deploying its matching website.
-- Casa Anastacia's confirmed launch pricing. Existing bookings retain their snapshots.
begin;

do $$
begin
  perform 1 from public.venue_settings where id and name='Casa Anastacia' for update;
  if not found then raise exception 'This configuration is intended for Casa Anastacia only.'; end if;
  if not exists(select 1 from public.courts where id=1 and active) then
    raise exception 'Activate Court 1 before applying the Casa Anastacia schedule.';
  end if;
  if exists(select 1 from public.bookings b where b.status in ('awaiting_payment','awaiting_verification','confirmed','blocked')
      and (b.status<>'awaiting_payment' or b.hold_expires_at>now())
      and (b.booking_date+(b.start_hour+b.duration)*interval '1 hour') at time zone 'Asia/Manila'>now()
      and (b.court_id<>1 or b.booking_type='open_play')) then
    raise exception 'Upcoming bookings on additional courts or open play must be resolved before reducing court inventory.';
  end if;
  if exists(select 1 from private.paddle_stack_sessions s where s.closed_at is null and s.play_date >= (now() at time zone 'Asia/Manila')::date) then
    raise exception 'Close the active Paddle Stack board before applying the new court capacity.';
  end if;
end;
$$;

update public.venue_settings
set hourly_rate=150, evening_hourly_rate=200, evening_start_hour=18,
    opening_hour=7, closing_hour=22, weekend_court_end_hour=18,
    open_play_enabled=true, open_play_start_hour=18, open_play_end_hour=22,
    open_play_price=150, open_play_capacity=12, equipment_rental_price=50, equipment_rental_hourly=true,
    schedule_config=jsonb_build_object(
      'weekly',jsonb_build_array(
        jsonb_build_object('id','casa-private','days',jsonb_build_array(1,2,3,4,5,6,7),'start',7,'end',18,'kind','court','rate',150,'capacity',private_court_capacity),
        jsonb_build_object('id','casa-open-play','days',jsonb_build_array(1,2,3,4,5,6,7),'start',18,'end',22,'kind','open_play','rate',150,'capacity',12)
      ),
      'overrides',coalesce(schedule_config->'overrides','[]'::jsonb)
    )
where id;

-- Keep historical court records; only the real court remains available to reserve.
update public.courts set active=false,revision=revision+1 where id<>1 and active;

-- Existing published membership copy is kept. Initialize the two blank plans
-- using the prices discussed with the venue and configure the member pass rate.
update public.membership_settings
set details=jsonb_build_object(
  'price_cents',case when id then 50000 else 30000 end,
  'plan_name',case when id then 'Annual membership' else 'Six-month membership' end,
  'price_period',case when id then 'year' else '6 months' end,
  'heading','Play more at Casa Anastacia',
  'introduction','Become a Casa Anastacia pickleball member and enjoy the member price for public open-play sessions.',
  'validity',case when id then 'Valid for one year from approval.' else 'Valid for six months from approval.' end,
  'redemption','Sign in to your approved membership account when booking open play. The member discount applies to your own eligible pass.',
  'home_summary','Member open-play rate of ₱120 per eligible session.',
  'benefits','[]'::jsonb
), revision=revision+1, court_discount_enabled=false, court_discount_revision=court_discount_revision+1
where not coalesce(details ? 'plan_name',false);

update public.membership_settings
set open_play_discount_enabled=true, open_play_discount_cents=3000, open_play_member_floor_cents=12000,
    open_play_discount_revision=open_play_discount_revision+1
where (open_play_discount_enabled,open_play_discount_cents,open_play_member_floor_cents) is distinct from (true,3000,12000);

update public.resort_settings
set booking_enabled=true, revision=revision+1
where id and not booking_enabled and exists(select 1 from public.venue_settings where id and gcash_name<>'' and gcash_qr_url like 'https://%');

commit;

select v.name, v.hourly_rate, v.evening_hourly_rate, v.open_play_price, v.open_play_capacity,
       v.equipment_rental_price, v.equipment_rental_hourly,
       (select count(*) from public.courts where active) as active_courts,
       (select booking_enabled from public.resort_settings where id) as resort_booking_enabled
from public.venue_settings v where v.id;
