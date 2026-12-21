begin;

create or replace function public.list_active_memberships(p_page integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  can_refund boolean := public.club_role() in ('owner', 'manager');
begin
  perform private.pos_require_staff();
  if p_page is null or p_page < 1 then raise exception 'Membership: Choose a valid page.'; end if;

  return (
    with active as (
      select distinct on (a.user_id)
        a.id, a.user_id, a.plan_name, a.starts_on, a.expires_on, a.pos_sale_id, a.payment_method
      from public.membership_applications a
      where a.user_id is not null and a.status = 'approved'
        and a.starts_on <= today and today < a.expires_on
      order by a.user_id, a.starts_on desc, a.reviewed_at desc, a.id desc
    ), page as (
      select a.id, a.plan_name, a.starts_on, a.expires_on,
        nullif(left(btrim(u.raw_user_meta_data->>'full_name'), 100), '') as full_name,
        case when a.pos_sale_id is not null and public.club_role() = 'cashier'
          then left(u.email, 1) || '•••@' || left(split_part(u.email, '@', 2), 1) || '•••'
          else u.email
        end as email,
        case when s.id is not null then
          jsonb_build_object('id', s.id, 'receipt_number', s.number, 'paid_cents', s.paid_cents, 'payment_method', a.payment_method)
        end as cancellable_sale
      from active a join auth.users u on u.id = a.user_id
      left join public.pos_sales s on can_refund and s.id = a.pos_sale_id
        and s.kind = 'membership' and s.status = 'completed' and s.paid_cents > 0 and s.refunded_cents = 0
      order by a.expires_on, a.id
      limit 10 offset (p_page::bigint - 1) * 10
    )
    select jsonb_build_object('row_count', (select count(*) from active),
      'rows', coalesce((select jsonb_agg(to_jsonb(page) order by expires_on, id) from page), '[]'::jsonb))
  );
end;
$$;

create function public.pos_void_membership_sale(p_sale uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  sale public.pos_sales%rowtype;
  payment public.pos_payments%rowtype;
  refund_shift uuid;
  reason text := btrim(p_reason);
begin
  perform private.pos_require_staff(true);
  if reason is null or char_length(reason) not between 3 and 200 then
    raise exception 'POS: Enter a reason for cancelling this membership sale.';
  end if;
  if exists (
    select 1 from public.pos_audit where entity_id = p_sale and action = 'membership.sale_voided'
  ) then return; end if;

  select p.* into payment
  from public.pos_payments p join public.pos_sales s on s.id = p.sale_id
  where s.id = p_sale and s.kind = 'membership' and s.paid_cents = p.amount_cents;
  if not found or payment.method not in ('cash', 'gcash') then
    raise exception 'POS: This membership payment could not be found.';
  end if;
  -- A cash entry error belongs to the original drawer, including after close.
  -- Lock the shift before the sale, as pos_refund and shift close do.
  if payment.method = 'cash' then
    select id into refund_shift from public.pos_shifts where id = payment.shift_id for update;
  else
    refund_shift := private.pos_open_shift_lock();
  end if;

  select * into sale from public.pos_sales where id = p_sale for update;
  if sale.status = 'refunded' and exists (
    select 1 from public.pos_audit where entity_id = p_sale and action = 'membership.sale_voided'
  ) then return; end if;
  if sale.status <> 'completed' or sale.refunded_cents <> 0 or not exists (
    select 1 from public.membership_applications where pos_sale_id = p_sale and status = 'approved'
  ) then
    raise exception 'POS: This membership sale has already been reversed or is no longer available.';
  end if;

  insert into public.pos_refunds(sale_id, amount_cents, method, reason, restock, shift_id, actor_id)
  values (sale.id, sale.paid_cents, payment.method, left('No payment collected. ' || reason, 200), false, refund_shift, auth.uid());
  update public.pos_sales set refunded_cents = paid_cents, status = 'refunded' where id = sale.id;
  update public.membership_applications set review_note = 'Sale cancelled. No payment was collected.'
  where pos_sale_id = sale.id and status = 'refunded';
  insert into public.pos_audit(actor_id, action, entity_id, detail)
  values (auth.uid(), 'membership.sale_voided', sale.id,
    jsonb_build_object('amount_cents', sale.paid_cents, 'method', payment.method, 'reason', reason));
end;
$$;

revoke all on function public.pos_void_membership_sale(uuid, text) from public, anon, authenticated;
grant execute on function public.pos_void_membership_sale(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
