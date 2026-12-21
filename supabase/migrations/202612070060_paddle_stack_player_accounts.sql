begin;

alter table private.paddle_stack_players
  add column user_id uuid references auth.users(id) on delete set null;
create unique index paddle_stack_players_account_session
  on private.paddle_stack_players (user_id, session_id) where user_id is not null;

create view private.paddle_stack_player_accounts as
  select u.id, u.email::text,
    nullif(btrim(regexp_replace(coalesce(nullif(btrim(p.nickname), ''),
      private.walk_in_account_name(u.raw_user_meta_data)), '[[:space:][:cntrl:]]+', ' ', 'g')), '') as full_name,
    p.skill_level
  from auth.users u
  left join public.player_profiles p on p.user_id = u.id
  where u.email_confirmed_at is not null and nullif(btrim(u.email), '') is not null
    and not exists (select 1 from public.staff_members s where s.user_id = u.id);

revoke all on private.paddle_stack_player_accounts from public, anon, authenticated;

create function public.paddle_stack_find_accounts(p_session uuid, p_query text)
returns table (id uuid, full_name text, email text, skill_level text, checked_in boolean, return_queue_number text)
language plpgsql stable security definer set search_path = '' as $$
declare
  search text := lower(btrim(p_query));
begin
  perform private.pos_require_staff();
  if search is null or length(search) not between 2 and 254 then
    raise exception 'Paddle Stack: Enter at least two characters of a name or the full email address.';
  end if;

  return query
    select a.id, a.full_name, case when lower(a.email) = search then a.email
      else left(a.email, 1) || '•••@' || left(split_part(a.email, '@', 2), 1) || '•••' end,
      case when p.id is null then a.skill_level else p.skill_level end,
      coalesce(p.state <> 'left', false),
      case when p.state = 'left' then p.queue_number::text end
    from private.paddle_stack_player_accounts a
    left join private.paddle_stack_players p on p.user_id = a.id and p.session_id = p_session
    where lower(a.email) = search or strpos(lower(a.full_name), search) > 0
    order by (lower(a.email) = search) desc, lower(a.full_name) nulls last, a.id
    limit 10;
end;
$$;

create function public.paddle_stack_check_in_account(
  p_session uuid, p_user uuid, p_return_queue_number text default null
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  account private.paddle_stack_player_accounts%rowtype;
  player private.paddle_stack_players%rowtype;
  display_name text;
begin
  perform private.pos_require_staff();
  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if not found or session.closed_at is not null then
    raise exception 'Paddle Stack: This session is closed.';
  end if;
  if now() >= private.paddle_stack_time(session.play_date, session.end_hour) then
    raise exception 'Paddle Stack: Check-in has ended.';
  end if;

  select * into account from private.paddle_stack_player_accounts where id = p_user;
  if not found then
    raise exception 'Paddle Stack: Choose a confirmed player account.';
  end if;

  select * into player from private.paddle_stack_players where session_id = p_session and user_id = p_user;
  if player.id is not null and player.state <> 'left' then return false; end if;
  -- A retry for an earlier check-in cannot move a checked-out player back to the queue.
  if player.queue_number::text is distinct from p_return_queue_number then
    raise exception 'Paddle Stack: This player’s check-in changed. Search for their account again.';
  end if;
  if session.capacity is not null and session.capacity <= (
    select count(*) from private.paddle_stack_players p where p.session_id = p_session and p.state <> 'left'
  ) then
    raise exception 'Paddle Stack: This session has reached its player limit.';
  end if;

  if player.id is not null then
    update private.paddle_stack_players
      set state = 'waiting', queue_number = nextval('private.paddle_stack_queue_number')
      where id = player.id and user_id = p_user;
    if not found then
      raise exception 'Paddle Stack: This player account is no longer available.';
    end if;
  else
    display_name := btrim(left(account.full_name, 40));
    insert into private.paddle_stack_players(id, session_id, user_id, name, skill_level)
      values (gen_random_uuid(), p_session, p_user,
        case when length(display_name) >= 2 then display_name else 'Player' end, account.skill_level);
  end if;
  return true;
end;
$$;

create function public.paddle_stack_my_match_record()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'played', count(*),
    'wins', count(*) filter (where m.points_for > m.points_against),
    'losses', count(*) filter (where m.points_for < m.points_against)
  )
  from private.paddle_stack_players p
  join lateral private.paddle_stack_finished_matches(p.session_id) m on m.player_id = p.id
  where p.user_id = auth.uid() and m.points_for + m.points_against > 0;
$$;

revoke all on function public.paddle_stack_find_accounts(uuid, text),
  public.paddle_stack_check_in_account(uuid, uuid, text), public.paddle_stack_my_match_record()
  from public, anon, authenticated;
grant execute on function public.paddle_stack_find_accounts(uuid, text),
  public.paddle_stack_check_in_account(uuid, uuid, text), public.paddle_stack_my_match_record()
  to authenticated;

notify pgrst, 'reload schema';
commit;
