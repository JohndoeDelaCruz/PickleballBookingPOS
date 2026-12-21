begin;

alter table private.paddle_stack_sessions
  add column use_waiting_order boolean not null default false;

create or replace function private.paddle_stack_next_players(p_session uuid)
returns uuid[] language sql stable set search_path = '' as $$
  with waiting as (
    select id, queue_number, skill_level, count(*) over (partition by skill_level) as at_level
    from private.paddle_stack_players
    where session_id = p_session and state = 'waiting'
  ), first_player as (
    select skill_level, at_level from waiting order by queue_number, id limit 1
  )
  select coalesce(array_agg(next.id order by next.queue_number, next.id), '{}'::uuid[])
  from (
    select w.id, w.queue_number
    from waiting w cross join first_player first
    join private.paddle_stack_sessions s on s.id = p_session
    where s.use_waiting_order or first.skill_level is null or first.at_level < 4 or w.skill_level = first.skill_level
    order by w.queue_number, w.id
    limit 4
  ) next;
$$;

create function public.paddle_stack_move_player(
  p_session uuid, p_player uuid, p_from text, p_to text,
  p_before uuid default null, p_expected uuid[] default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  waiting_players uuid[];
  queue_numbers bigint[];
  remaining uuid[];
  reordered uuid[];
  target_position integer;
begin
  perform private.pos_require_staff();
  if p_from is null or p_from not in ('waiting', 'resting') or p_to is null or p_to not in ('waiting', 'resting')
    or (p_to = 'resting' and (p_from = 'resting' or p_before is not null)) then
    raise exception 'Paddle Stack: Choose a valid queue move.';
  end if;
  if p_to = 'waiting' and (p_from = 'waiting' or p_before is not null) and public.is_staff() is not true then
    raise exception 'Paddle Stack: Manager or owner access is required to reorder the queue.';
  end if;

  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if not found or session.closed_at is not null
     or clock_timestamp() >= private.paddle_stack_time(session.play_date, session.end_hour) then
    raise exception 'Paddle Stack: The waiting queue is closed.';
  end if;
  if not exists (select 1 from private.paddle_stack_players where id = p_player and session_id = p_session and state = p_from) then
    raise exception 'Paddle Stack: That player moved. Review the current queue and try again.';
  end if;

  if p_to = 'resting' then
    update private.paddle_stack_players set state = 'resting' where id = p_player;
    return;
  end if;
  if p_from = 'resting' and p_before is null then
    update private.paddle_stack_players set state = 'waiting', queue_number = nextval('private.paddle_stack_queue_number')
    where id = p_player;
    return;
  end if;

  select coalesce(array_agg(id order by queue_number, id), '{}'::uuid[]), array_agg(queue_number order by queue_number, id)
  into waiting_players, queue_numbers
  from private.paddle_stack_players where session_id = p_session and state = 'waiting';
  if waiting_players is distinct from p_expected then
    raise exception 'Paddle Stack: The queue changed. Review the current queue and try again.';
  end if;
  remaining := array_remove(waiting_players, p_player);
  if p_before is null then
    reordered := array_append(remaining, p_player);
  else
    target_position := array_position(remaining, p_before);
    if target_position is null then
      raise exception 'Paddle Stack: The queue changed. Review the current queue and try again.';
    end if;
    reordered := remaining[:target_position - 1] || array[p_player] || remaining[target_position:];
  end if;
  if reordered = waiting_players then return; end if;
  if p_from = 'resting' then
    queue_numbers := array_append(queue_numbers, nextval('private.paddle_stack_queue_number'));
  end if;

  update private.paddle_stack_players p set state = 'waiting', queue_number = ordered.queue_number
  from unnest(reordered, queue_numbers) as ordered(id, queue_number)
  where p.id = ordered.id and p.session_id = p_session;
  update private.paddle_stack_sessions set use_waiting_order = true where id = p_session;
end;
$$;

create function private.paddle_stack_restore_rotation()
returns trigger language plpgsql set search_path = '' as $$
begin
  update private.paddle_stack_sessions set use_waiting_order = false where id = new.session_id and use_waiting_order;
  return new;
end;
$$;

create trigger paddle_stack_restore_rotation after insert on private.paddle_stack_games
  for each row execute function private.paddle_stack_restore_rotation();

create or replace function public.paddle_stack_shuffle(p_session uuid, p_expected uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  session private.paddle_stack_sessions%rowtype;
  waiting_players uuid[];
  queue_numbers bigint[];
  shuffled_players uuid[];
begin
  perform private.pos_require_staff();
  select * into session from private.paddle_stack_sessions where id = p_session for update;
  if not found or session.closed_at is not null
     or clock_timestamp() >= private.paddle_stack_time(session.play_date, session.end_hour) then
    raise exception 'Paddle Stack: The waiting queue is closed.';
  end if;

  select coalesce(array_agg(p.id order by p.queue_number), '{}'::uuid[]), array_agg(p.queue_number order by p.queue_number)
    into waiting_players, queue_numbers
    from private.paddle_stack_players p where p.session_id = p_session and p.state = 'waiting';
  if waiting_players is distinct from p_expected then
    raise exception 'Paddle Stack: The queue changed. Review the current queue and try again.';
  end if;
  if cardinality(waiting_players) < 2 then
    raise exception 'Paddle Stack: At least two players must be waiting to shuffle the queue.';
  end if;

  -- Always change the order so replaying the same request cannot reshuffle the queue.
  loop
    select array_agg(player_id order by random()) into shuffled_players
      from unnest(waiting_players) as player_id;
    exit when shuffled_players <> waiting_players;
  end loop;

  update private.paddle_stack_players p set queue_number = shuffled.queue_number
    from unnest(shuffled_players, queue_numbers) as shuffled(id, queue_number)
    where p.id = shuffled.id and p.session_id = p_session and p.state = 'waiting';
  update private.paddle_stack_sessions set use_waiting_order = false where id = p_session and use_waiting_order;
end;
$$;

revoke all on function public.paddle_stack_move_player(uuid, uuid, text, text, uuid, uuid[]),
  private.paddle_stack_restore_rotation() from public, anon, authenticated;
grant execute on function public.paddle_stack_move_player(uuid, uuid, text, text, uuid, uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
