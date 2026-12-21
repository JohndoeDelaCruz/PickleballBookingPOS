import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import type { CurrentMatch, MonthlyLeaderboard, PlayerOpenPlay, PlayerRecognition, SessionHistory, StackBoard, StackFinalResults, StackSession, StackSkill } from "../src/lib/paddle-stack";
import type { PlayerResultProfile } from "../src/lib/player";

test("Paddle Stack keeps the queue, court permissions, and final scores consistent", async (t) => {
  const db = new PGlite({ extensions: { btree_gist } });
  const staff = randomUUID();
  const customer = randomUUID();

  async function as<T>(user: string, action: () => Promise<T>) {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await db.exec(user ? "set role authenticated" : "set role anon");
    try {
      return await action();
    } finally {
      await db.exec("reset role");
    }
  }

  async function call<T>(user: string, name: string, args: unknown[] = []) {
    return as(user, async () => {
      const parameters = args.map((_, index) => `$${index + 1}`).join(", ");
      const result = await db.query<{ result: T }>(`select public.${name}(${parameters}) as result`, args);
      return result.rows[0].result;
    });
  }

  async function finishTiedGame(session: string, game: string) {
    await call(staff, "paddle_stack_score", [session, game, 0, "point_a"]);
    await call(staff, "paddle_stack_score", [session, game, 1, "point_b"]);
    await call(staff, "paddle_stack_score", [session, game, 2, "finish"]);
  }

  async function expectedOpeningOrder(ids: string[]) {
    await db.exec("select setseed(0.42)");
    const { rows: [{ shuffled }] } = await db.query<{ shuffled: string[] }>(
      "select array_agg(id order by random()) as shuffled from unnest($1::uuid[]) as id", [ids],
    );
    await db.exec("select setseed(0.42)");
    return shuffled;
  }

  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create schema storage;
      create schema extensions;
      set search_path = public, extensions;
      grant usage on schema public, auth, storage to anon, authenticated;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant select, insert, update on storage.objects to anon, authenticated;
      alter default privileges grant execute on functions to anon, authenticated;
      alter default privileges grant all on tables to anon, authenticated;
    `);
    for (const migration of (await readdir("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
      await db.exec(await readFile(`supabase/migrations/${migration}`, "utf8"));
    }
    await db.query("insert into auth.users values ($1, 'staff@example.test'), ($2, 'player@example.test')", [staff, customer]);
    await db.query("insert into public.staff_members(user_id, role) values ($1, 'cashier')", [staff]);
    const schedule = {
      weekly: [{ id: "open", days: [1, 2, 3, 4, 5, 6, 7], start: 0, end: 24, kind: "open_play", rate: 50, capacity: 9 }],
      overrides: [],
    };
    await db.query("update public.venue_settings set schedule_config = $1", [JSON.stringify(schedule)]);

    await assert.rejects(() => call(customer, "paddle_stack_open", [0, 24]), /staff access/);
    await assert.rejects(() => call(staff, "paddle_stack_open", [1, 24]), /open-play session/);
    const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
    assert.equal(await call(staff, "paddle_stack_open", [0, 24]), session);
    assert.equal((await call<StackSession[]>(staff, "paddle_stack_sessions"))[0].id, session);

    const manage = (action: string, args: unknown[] = []) =>
      call<string | null>(staff, "paddle_stack_manage", [session, action, ...args]);
    const board = (user = "", key: string | null = null, staffView = false) =>
      call<StackBoard>(user, "get_paddle_stack", [session, key, staffView]);
    const currentMatches = (user: string = customer) => as(user, async () => (
      await db.query<CurrentMatch>("select * from public.current_paddle_stack_matches()")
    ).rows);
    const players = Array.from({ length: 10 }, (_, index) => ({
      id: randomUUID(),
      name: `Player ${index + 1}`,
    }));
    const checkIn = (index: number) =>
      manage("check_in", [null, players[index].id, players[index].name]);

    await t.test("only staff check players in and the public board shows just the active queue", async () => {
      assert.deepEqual(await currentMatches(), []);
      await assert.rejects(() => currentMatches(""), /permission denied/);
      await assert.rejects(() => call(customer, "paddle_stack_manage", [session, "check_in", null, players[0].id, "Player 1"]), /staff access/);
      await assert.rejects(() => call("", "paddle_stack_manage", [session, "close"]), /permission denied/);
      await assert.rejects(() => as(customer, () => db.exec("select * from private.paddle_stack_courts")), /permission denied/);
      for (let index = 0; index < 3; index++) await checkIn(index);
      await assert.rejects(() => manage("call", [1, null, null, players.slice(0, 3).map(({ id }) => id)]), /Four players/);
      assert.equal((await board()).opening_shuffle_pending, true);
      for (let index = 3; index < 9; index++) await checkIn(index);
      await checkIn(0);
      await assert.rejects(() => checkIn(9), /player limit/);
      assert.deepEqual((await board()).waiting, players.slice(0, 9));

      await manage("pause", [null, players[8].id]);
      assert.deepEqual((await board(customer, null, true)).resting, []);
      assert.deepEqual((await board(staff, null, true)).resting, [players[8]]);
      await manage("leave", [null, players[8].id]);
      await checkIn(9);
      assert.equal((await board()).checked_in, 9);
    });

    await t.test("older staff clients can manually shuffle the waiting queue before play", async () => {
      const before = (await board()).waiting.map((player) => player.id);
      const shuffle = (user: string, expected: string[]) =>
        call(user, "paddle_stack_shuffle", [session, expected]);
      await assert.rejects(() => shuffle(customer, before), /staff access/);
      await assert.rejects(() => shuffle("", before), /permission denied/);
      await assert.rejects(() => shuffle(staff, before.slice(0, 4)), /queue changed/);
      await shuffle(staff, before);
      const after = (await board()).waiting.map((player) => player.id);
      assert.notDeepEqual(after, before);
      assert.deepEqual(new Set(after), new Set(before));
      await assert.rejects(() => shuffle(staff, before), /queue changed/);
      assert.deepEqual((await board()).waiting.map((player) => player.id), after);
    });

    const startingQueue = (await board()).waiting;
    const startingIds = startingQueue.map(({ id }) => id);
    const openingOrder = await expectedOpeningOrder(startingIds);
    const shuffled = openingOrder.map((id) => startingQueue.find((player) => player.id === id)!);
    const firstFour = shuffled.slice(0, 4).map((player) => player.id);
    const secondFour = shuffled.slice(4, 8).map((player) => player.id);
    const lastWaiting = shuffled[8];

    await t.test("the first call shuffles everyone waiting and later calls preserve that order", async () => {
      assert.equal((await board()).opening_shuffle_pending, true);
      await assert.rejects(() => manage("call", [1, null, null, startingIds.slice(4, 8)]), /queue changed/);
      assert.deepEqual((await board()).waiting, startingQueue);
      assert.equal((await board()).opening_shuffle_pending, true);
      await manage("call", [1, null, null, startingIds.slice(0, 4)]);
      const firstCall = await board();
      assert.equal(firstCall.opening_shuffle_pending, false);
      assert.deepEqual(firstCall.waiting, shuffled.slice(4));
      await assert.rejects(() => manage("call", [1, null, null, secondFour]), /current game/);
      await assert.rejects(() => manage("call", [2, null, null, firstFour]), /queue changed/);
      await manage("call", [2, null, null, secondFour]);
      const current = await board();
      assert.deepEqual(current.courts.map((court) => new Set(court.game?.players)), [
        new Set(shuffled.slice(0, 4).map((player) => player.name)),
        new Set(shuffled.slice(4, 8).map((player) => player.name)),
      ]);
      assert.deepEqual(current.waiting, [lastWaiting]);
      const matches = await currentMatches();
      assert.deepEqual(matches, current.courts.map(({ name, game }) => ({
        session_id: session,
        court_name: name,
        game: { id: game!.id, team_a: 0, team_b: 0, players: game!.players },
      })));
      await assert.rejects(() => call(staff, "paddle_stack_shuffle", [session, [lastWaiting.id]]), /before the first game/i);
    });

    await t.test("scorer links are scoped and revocable, and stale updates cannot add points twice", async () => {
      const key = await manage("assign", [1]);
      const current = await board("", key);
      const game = current.courts[0].game!;
      const otherGame = current.courts[1].game!;
      const score = (id: string, revision: number, action: string, token = key, user = "") =>
        call(user, "paddle_stack_score", [session, id, revision, action, token]);

      assert.equal(current.score_court, 1);
      assert.equal((await board()).score_court, null);
      assert.ok(!JSON.stringify(current).includes(key!));
      await assert.rejects(() => score(otherGame.id, 0, "point_a"), /valid scorekeeper link/);
      await assert.rejects(() => score(game.id, 0, "point_a", null), /valid scorekeeper link/);
      await score(game.id, 0, "point_a");
      assert.equal((await currentMatches())[0].game.team_a, 1);
      await assert.rejects(() => score(game.id, 0, "point_a"), /game changed/);
      await score(game.id, 1, "point_b");
      await score(game.id, 2, "undo");
      const replacement = await manage("assign", [1]);
      await assert.rejects(() => score(game.id, 3, "point_a"), /valid scorekeeper link/);
      assert.equal((await board("", key)).score_court, null);
      assert.equal((await board("", replacement)).score_court, 1);
      await manage("revoke", [1]);
      await assert.rejects(() => score(game.id, 3, "finish", replacement), /valid scorekeeper link/);
      await assert.rejects(() => manage("close"), /finish the games/i);
      const activeKey = await manage("assign", [1]);
      await score(game.id, 3, "finish", activeKey);
      assert.deepEqual((await currentMatches()).map(({ game }) => game.id), [otherGame.id]);
      const afterFinish = [lastWaiting.id, ...firstFour];
      assert.deepEqual((await board()).waiting.map(({ id }) => id), afterFinish);
      await assert.rejects(() => score(game.id, 3, "finish", activeKey), /game changed/);
      assert.deepEqual((await board()).waiting.map(({ id }) => id), afterFinish);
      await finishTiedGame(session, otherGame.id);
      const finished = await board(staff, null, true);
      assert.equal(finished.results.length, 2);
      assert.deepEqual(finished.results.find((result) => result.id === game.id)?.team_a, 1);
      assert.deepEqual(finished.results.find((result) => result.id === game.id)?.team_b, 0);
      assert.deepEqual(finished.waiting.map(({ id }) => id), [...afterFinish, ...secondFour]);
      assert.deepEqual(finished.resting, []);
    });

    await t.test("the next matchup splits former teammates when only four players are available", async () => {
      const finished = await board();
      const winners = finished.courts[0].game!.players.slice(0, 2);
      await manage("pause", [null, lastWaiting.id]);
      for (const id of secondFour) await manage("pause", [null, id]);
      await manage("call", [1, null, null, firstFour]);
      const rematch = (await board()).courts[0].game!;
      assert.equal(rematch.players.slice(0, 2).filter((name) => winners.includes(name)).length, 1);
      assert.equal(rematch.players.slice(2).filter((name) => winners.includes(name)).length, 1);
      await finishTiedGame(session, rematch.id);

      // Sit out the others so pairs from two previous games are up next.
      const firstPair = rematch.players.slice(0, 2);
      const secondPair = finished.courts[1].game!.players.slice(0, 2);
      for (const { id, name } of shuffled.slice(4, 8)) {
        if (secondPair.includes(name)) await manage("rejoin", [null, id]);
      }
      const mixedFour = [];
      for (const player of (await board()).waiting) {
        if (firstPair.includes(player.name) || secondPair.includes(player.name)) mixedFour.push(player.id);
        else await manage("pause", [null, player.id]);
      }
      await manage("call", [2, null, null, mixedFour]);
      const mixedGame = (await board()).courts[1].game!;
      assert.equal(mixedGame.players.slice(0, 2).filter((name) => firstPair.includes(name)).length, 1);
      assert.equal(mixedGame.players.slice(0, 2).filter((name) => secondPair.includes(name)).length, 1);
      await finishTiedGame(session, mixedGame.id);
      assert.deepEqual((await board()).waiting.map(({ id }) => id), mixedFour);
      assert.ok((await board(staff, null, true)).resting.some(({ id }) => id === lastWaiting.id));
    });

    await t.test("players can requeue at the back, and closing retires the queue", async () => {
      const waiting = (await board()).waiting;
      await manage("rejoin", [null, lastWaiting.id]);
      await manage("rejoin", [null, lastWaiting.id]);
      assert.deepEqual((await board()).waiting, [...waiting, lastWaiting]);
      await manage("close");
      assert.equal((await board()).status, "closed");
      assert.deepEqual((await board()).waiting, []);
      await assert.rejects(() => manage("rejoin", [null, shuffled[2].id]), /closed/);
      await assert.rejects(() => call(staff, "paddle_stack_shuffle", [session, []]), /closed/);
      assert.equal((await db.query("select id from public.bookings")).rows.length, 0);
      const settings = await db.query<{ schedule_config: unknown }>("select schedule_config from public.venue_settings");
      assert.deepEqual(settings.rows[0].schedule_config, schedule);
    });

    await t.test("the match feed excludes closed and expired sessions even with unfinished games", async () => {
      await db.query(`update private.paddle_stack_games set finished_at = null
        where id = (select id from private.paddle_stack_games where session_id = $1 order by started_at desc limit 1)`, [session]);
      assert.deepEqual(await currentMatches(), []);
      await db.query(`update private.paddle_stack_sessions
        set closed_at = null, play_date = (now() at time zone 'Asia/Manila')::date - 2
        where id = $1`, [session]);
      assert.deepEqual(await currentMatches(), []);
    });

    await t.test("skill levels balance a fixed group and late arrivals join the back", async () => {
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const manage = (action: string, args: unknown[]) =>
        call(staff, "paddle_stack_manage", [session, action, ...args]);
      const board = (user: string = staff) => call<StackBoard>(user, "get_paddle_stack", [session, null, true]);
      const levels: (StackSkill | null)[] = [
        "beginner", "advanced", "beginner", "intermediate", "beginner", "beginner", null, null,
      ];
      const queued = levels.map((skill, index) => ({ id: randomUUID(), name: `Skill player ${index + 1}`, skill }));
      const checkIn = ({ id, name, skill }: typeof queued[number]) =>
        manage("check_in", [null, id, name, null, skill]);
      const setSkill = (index: number, skill: StackSkill | null) =>
        manage("set_skill", [null, queued[index].id, null, null, skill]);

      await assert.rejects(
        () => manage("check_in", [null, randomUUID(), "Invalid player", null, "expert"]),
        /valid skill level/,
      );
      const lateArrival = queued[7];
      for (const player of queued.slice(0, 7)) await checkIn(player);
      await checkIn(queued[0]);
      assert.equal((await board()).checked_in, 7);
      assert.equal((await board()).waiting[0].skill_level, "beginner");
      assert.ok((await board(customer)).waiting.every((player) => !("skill_level" in player)));
      assert.ok((await board("")).waiting.every((player) => !("skill_level" in player)));
      await assert.rejects(
        () => call(customer, "paddle_stack_manage", [session, "set_skill", null, queued[0].id, null, null, "advanced"]),
        /staff access/,
      );
      await assert.rejects(
        () => call("", "paddle_stack_manage", [session, "set_skill", null, queued[0].id, null, null, "advanced"]),
        /permission denied/,
      );

      const beginnerIds = [0, 2, 4, 5].map((i) => queued[i].id);
      const fifoIds = queued.slice(0, 4).map((player) => player.id);
      assert.deepEqual((await board()).next_players, fifoIds);
      assert.deepEqual((await board("")).next_players, fifoIds);
      await assert.rejects(() => manage("call", [1, null, null, beginnerIds]), /queue changed/);

      // Start with four available to play and check the skill split after the draw.
      for (const player of queued.slice(4, 7)) await manage("pause", [null, player.id]);
      await manage("call", [1, null, null, fifoIds]);
      let game = (await board()).courts[0].game!;
      const teamOf = (name: string) => Math.floor(game.players.indexOf(name) / 2);
      assert.notEqual(teamOf(queued[0].name), teamOf(queued[2].name));
      await assert.rejects(() => setSkill(0, "advanced"), /waiting or resting/);
      for (const player of queued.slice(4, 7)) await manage("rejoin", [null, player.id]);
      await checkIn(lateArrival);
      assert.deepEqual((await board()).waiting.map(({ id }) => id), queued.slice(4).map(({ id }) => id));
      await finishTiedGame(session, game.id);

      // Bring the first four back together to test their splits independently of group mixing.
      for (const player of queued) await manage("pause", [null, player.id]);
      for (const player of queued.slice(0, 4)) await manage("rejoin", [null, player.id]);
      assert.deepEqual((await board()).next_players, fifoIds);
      await assert.rejects(() => manage("call", [1, null, null, beginnerIds]), /queue changed/);
      // A modest skill gap lets the matchup rotate recent partners.
      await setSkill(2, "intermediate");
      await manage("call", [1, null, null, fifoIds]);
      game = (await board()).courts[0].game!;
      const skills = new Map(queued.slice(0, 4).map(({ name }, index) => [name, [1, 3, 2, 2][index]]));
      const teamSkill = (names: string[]) => names.reduce((total, name) => total + skills.get(name)!, 0);
      assert.ok(Math.abs(teamSkill(game.players.slice(0, 2)) - teamSkill(game.players.slice(2))) <= 2);
      const next = await board();
      assert.deepEqual(next.waiting, []);
    });

    await t.test("managers and owners can pick four waiting players while preserving the queue", async () => {
      const manager = randomUUID(), owner = randomUUID();
      await db.query("insert into auth.users(id, email) values ($1,'manager@example.test'), ($2,'owner@example.test')", [manager, owner]);
      await db.query("insert into public.staff_members(user_id, role) values ($1,'manager'), ($2,'owner')", [manager, owner]);
      await db.exec(`update private.paddle_stack_sessions set play_date = play_date - 3, closed_at = now()
        where play_date = (now() at time zone 'Asia/Manila')::date`);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const queued = players.map((player) => ({ ...player, id: randomUUID() })).slice(0, 7);
      for (const player of queued)
        await call(staff, "paddle_stack_manage", [session, "check_in", null, player.id, player.name]);
      const pick = (actor: string, ids: string[], court = 1) =>
        call(actor, "paddle_stack_manage", [session, "call_selected", court, null, null, ids]);
      const board = () => call<StackBoard>(manager, "get_paddle_stack", [session, null, true]);
      const choices = [5, 1, 4, 3].map((i) => queued[i].id);
      await assert.rejects(() => pick(staff, choices), /Manager or owner access/);
      await assert.rejects(() => pick(customer, choices), /staff access/);
      await assert.rejects(() => pick("", choices), /permission denied/);
      await assert.rejects(() => pick(manager, choices.slice(1)), /Pick four waiting players/);
      await assert.rejects(() => pick(manager, [choices[0], ...choices.slice(0, 3)]), /different players/);
      await assert.rejects(() => pick(manager, [players[0].id, ...choices.slice(1)]), /still waiting in this session/);
      await call(staff, "paddle_stack_manage", [session, "pause", null, choices[0]]);
      await assert.rejects(() => pick(manager, choices), /still waiting in this session/);
      await call(staff, "paddle_stack_manage", [session, "rejoin", null, choices[0]]);
      assert.equal((await board()).courts[0].game, null);

      await pick(manager, choices);
      const picked = await board();
      assert.deepEqual(new Set(picked.courts[0].game!.players), new Set([5, 1, 4, 3].map((i) => queued[i].name)));
      assert.deepEqual(picked.waiting.map(({ id }) => id), [0, 2, 6].map((i) => queued[i].id));
      await assert.rejects(() => pick(owner, choices), /Finish the current game/);
      await assert.rejects(() => pick(owner, choices, 2), /still waiting in this session/);

      const game = picked.courts[0].game!;
      assert.deepEqual(picked.player_stats, {});
      await call(staff, "paddle_stack_score", [session, game.id, 0, "point_a"]);
      await call(staff, "paddle_stack_score", [session, game.id, 1, "finish"]);
      const firstStats = (await board()).player_stats!;
      for (const player of queued) {
        const position = game.players.indexOf(player.name);
        if (position < 0) {
          assert.equal(firstStats[player.id], undefined);
        } else {
          const won = position < 2;
          assert.deepEqual(firstStats[player.id], {
            series_points: won ? 1 : 0,
            last_match: {
              points_for: won ? 1 : 0, points_against: won ? 0 : 1,
              opponents: won ? game.players.slice(2) : game.players.slice(0, 2),
            },
          });
        }
      }
      assert.equal((await call<StackBoard>(customer, "get_paddle_stack", [session, null, true])).player_stats, undefined);
      assert.equal((await call<StackBoard>("", "get_paddle_stack", [session])).player_stats, undefined);

      await pick(owner, choices, 2);
      const rematch = (await board()).courts[1].game!;
      assert.deepEqual(new Set(rematch.players), new Set(game.players));
      await finishTiedGame(session, rematch.id);
      const afterTie = (await board()).player_stats!;
      for (const player of queued.filter(({ id }) => choices.includes(id))) {
        const onTeamA = rematch.players.indexOf(player.name) < 2;
        assert.deepEqual(afterTie[player.id], {
          series_points: firstStats[player.id].series_points,
          last_match: {
            points_for: 1, points_against: 1,
            opponents: onTeamA ? rematch.players.slice(2) : rematch.players.slice(0, 2),
          },
        });
      }
    });

    await t.test("moving players between queues and reordering sets the next court lineup", async () => {
      const manager = randomUUID();
      await db.query("insert into auth.users(id, email) values ($1,'queue-manager@example.test')", [manager]);
      await db.query("insert into public.staff_members(user_id, role) values ($1,'manager')", [manager]);
      await db.exec(`update private.paddle_stack_sessions set play_date = play_date - 4, closed_at = now()
        where play_date = (now() at time zone 'Asia/Manila')::date`);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const queued = players.slice(0, 9).map((player) => ({ ...player, id: randomUUID() }));
      const ids = queued.map(({ id }) => id);
      for (const [index, player] of queued.entries()) {
        await call(staff, "paddle_stack_manage", [session, "check_in", null, player.id, player.name, null,
          index === 1 || index === 5 ? "intermediate" : "beginner"]);
      }
      const read = (actor: string = manager) => call<StackBoard>(actor, "get_paddle_stack", [session, null, Boolean(actor)]);
      const order = async () => (await read()).waiting.map(({ id }) => id);
      const move = (actor: string, player: string, from: string, to: string, before: string | null = null, expected?: string[]) =>
        call(actor, "paddle_stack_move_player", [session, player, from, to, before, expected ?? null]);
      assert.deepEqual((await read()).next_players, ids.slice(0, 4));
      await assert.rejects(() => move("", ids[5], "waiting", "resting"), /permission denied/);
      await assert.rejects(() => move(customer, ids[5], "waiting", "resting"), /staff access/);
      await assert.rejects(() => move(staff, ids[5], "waiting", "waiting", ids[1], ids), /Manager or owner access/);
      await move(staff, ids[5], "waiting", "resting");
      assert.deepEqual((await read()).resting.map(({ id }) => id), [ids[5]]);
      await assert.rejects(() => move(staff, ids[5], "waiting", "resting"), /That player moved/);
      await assert.rejects(() => move(staff, ids[5], "resting", "waiting", ids[1], ids), /Manager or owner access/);
      await move(staff, ids[5], "resting", "waiting");
      assert.deepEqual(await order(), [0, 1, 2, 3, 4, 6, 7, 8, 5].map((i) => ids[i]));

      await move(staff, ids[5], "waiting", "resting");
      await assert.rejects(() => move(manager, ids[5], "resting", "waiting", ids[1], ids), /queue changed/);
      await move(manager, ids[5], "resting", "waiting", ids[1], await order());
      await move(manager, ids[8], "waiting", "waiting", ids[0], await order());
      const next = [8, 0, 5, 1].map((i) => ids[i]);
      assert.deepEqual(await order(), [...next, ...[2, 3, 4, 6, 7].map((i) => ids[i])]);
      assert.deepEqual((await read()).next_players, next);
      assert.deepEqual((await read("")).next_players, next);

      const openingOrder = await expectedOpeningOrder(await order());
      await call(staff, "paddle_stack_manage", [session, "call", 1, null, null, next]);
      assert.deepEqual(await order(), openingOrder.slice(4));
      const moved = openingOrder[8];
      await move(manager, moved, "waiting", "waiting", openingOrder[4], await order());
      const reordered = [moved, ...openingOrder.slice(4, 8)];
      assert.deepEqual(await order(), reordered);
      assert.deepEqual((await read()).next_players, reordered.slice(0, 4));
      await call(staff, "paddle_stack_manage", [session, "call", 2, null, null, reordered.slice(0, 4)]);
      assert.deepEqual(await order(), reordered.slice(4));
    });

    await t.test("a fixed group rotates recent partners and opponents", async () => {
      await db.exec(`update private.paddle_stack_sessions set play_date = play_date - 8, closed_at = now()
        where play_date = (now() at time zone 'Asia/Manila')::date`);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const queued = players.slice(0, 6).map((player) => ({ ...player, id: randomUUID() }));
      for (const { id, name } of queued) {
        await call(staff, "paddle_stack_manage", [session, "check_in", null, id, name]);
      }
      async function pastGame(lineup: number[], minutesAgo: number) {
        const ids = lineup.map((index) => queued[index].id);
        const { rows: [{ id }] } = await db.query<{ id: string }>(
          `insert into private.paddle_stack_games (session_id, court_id, players, points, started_at, finished_at)
            values ($1, 1, $2, '{1,2}', now() - make_interval(mins => $3 + 10), now() - make_interval(mins => $3)) returning id`,
          [session, ids, minutesAgo],
        );
        // Set the fixture lineup after the team-pairing trigger has run.
        await db.query("update private.paddle_stack_games set players = $1 where id = $2", [ids, id]);
      }
      const callNext = async () => {
        const read = () => call<StackBoard>(staff, "get_paddle_stack", [session, null, true]);
        const { next_players } = await read();
        await call(staff, "paddle_stack_manage", [session, "call", 1, null, null, next_players]);
        return (await read()).courts[0].game!;
      };

      await pastGame([0, 1, 2, 3], 30);
      await pastGame([0, 1, 2, 3], 20);
      await pastGame([0, 2, 1, 3], 10);
      for (const { id } of queued.slice(4)) await call(staff, "paddle_stack_manage", [session, "pause", null, id]);
      const withNewPartners = await callNext();
      assert.deepEqual(new Set(withNewPartners.players.slice(0, 2)), new Set([queued[0].name, queued[3].name]));

      await finishTiedGame(session, withNewPartners.id);
      await db.query("delete from private.paddle_stack_games where session_id = $1", [session]);
      await pastGame([0, 4, 1, 5], 10);
      const withFewerRepeatOpponents = await callNext();
      assert.deepEqual(new Set(withFewerRepeatOpponents.players.slice(0, 2)), new Set([queued[0].name, queued[1].name]));
    });

    await t.test("two courts mix repeat groups while passing over a waiting player at most once", async () => {
      await db.exec(`update private.paddle_stack_sessions set play_date = play_date - 10, closed_at = now()
        where play_date = (now() at time zone 'Asia/Manila')::date`);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const queued = players.slice(0, 8).map((player) => ({ ...player, id: randomUUID() }));
      const names = new Map<string, string>(queued.map(({ id, name }) => [id, name]));
      for (const { id, name } of queued) await call(staff, "paddle_stack_manage", [session, "check_in", null, id, name]);
      const board = (user: string = staff) => call<StackBoard>(user, "get_paddle_stack", [session]);
      async function start(court: number, expected: string[]) {
        await call(staff, "paddle_stack_manage", [session, "call", court, null, null, expected]);
        return (await board()).courts[court - 1].game!;
      }
      const first = await start(1, (await board()).next_players!);
      const second = await start(2, (await board()).next_players!);
      await finishTiedGame(session, first.id);
      await finishTiedGame(session, second.id);

      const ready = await board();
      const fifo = ready.waiting.slice(0, 4).map(({ id }) => id);
      await assert.rejects(() => start(1, fifo), /queue changed/);
      assert.deepEqual((await board("")).next_players, ready.next_players);
      const partners = new Map(queued.map(({ name }) => [name, new Set<string>()]));
      const opponents = new Map(queued.map(({ name }) => [name, new Set<string>()]));
      function record(game: typeof first) {
        for (const [index, name] of game.players.entries()) {
          partners.get(name)!.add(game.players[index ^ 1]);
          game.players.slice(index < 2 ? 2 : 0, index < 2 ? 4 : 2).forEach((opponent) => opponents.get(name)!.add(opponent));
        }
      }
      record(first);
      record(second);
      for (let round = 0; round < 6; round++) {
        const { waiting, next_players: lineup } = await board();
        assert.ok(lineup && lineup.length === 4);
        assert.deepEqual(lineup.slice(0, 2), waiting.slice(0, 2).map(({ id }) => id));
        assert.ok(lineup.every((id) => waiting.slice(0, 6).some((player) => player.id === id)));
        const mixed = await start(1, lineup);
        assert.deepEqual(new Set(mixed.players), new Set(lineup.map((id) => names.get(id))));
        const remaining = (await board()).next_players!;
        assert.ok(waiting.slice(0, 4).filter(({ id }) => !lineup.includes(id)).every(({ id }) => remaining.includes(id)));
        const other = await start(2, remaining);
        record(mixed);
        record(other);
        await finishTiedGame(session, mixed.id);
        await finishTiedGame(session, other.id);
      }
      assert.ok([...partners.values()].every((seen) => seen.size >= 4));
      assert.ok([...opponents.values()].every((seen) => seen.size >= 5));
      assert.ok((await board()).rankings?.players.every(({ played }) => played === 7));
    });

    await t.test("the matchmaker remembers partner and opponent roles beyond the last six games", async () => {
      await db.exec(`update private.paddle_stack_sessions set play_date = play_date - 14, closed_at = now()
        where play_date = (now() at time zone 'Asia/Manila')::date`);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const group = players.slice(0, 7).map((player) => ({ ...player, id: randomUUID() }));
      for (const { id, name } of group) await call(staff, "paddle_stack_manage", [session, "check_in", null, id, name]);

      async function recordGame(indices: number[], minutesAgo: number, voided = false) {
        const ids = indices.map((index) => group[index].id);
        const { rows: [{ id }] } = await db.query<{ id: string }>(
          `insert into private.paddle_stack_games (session_id, court_id, players, points, started_at, finished_at, voided_at)
            values ($1, 1, $2, '{1,2}', now() - make_interval(mins => $3 + 1),
              now() - make_interval(mins => $3), case when $4 then now() end) returning id`,
          [session, ids, minutesAgo, voided],
        );
        await db.query("update private.paddle_stack_games set players = $1 where id = $2", [ids, id]);
      }

      await recordGame([0, 1, 2, 3], 50);
      for (let index = 0; index < 4; index++) {
        for (let game = 0; game < 6; game++) await recordGame([index, 4, 5, 6], 40 - index * 6 - game);
      }
      // A voided score does not count as an encounter, even when its teams are the preferred split.
      await recordGame([0, 2, 1, 3], 5, true);
      for (const { id } of group.slice(4)) await call(staff, "paddle_stack_manage", [session, "pause", null, id]);

      const read = () => call<StackBoard>(staff, "get_paddle_stack", [session]);
      const { next_players } = await read();
      assert.deepEqual(next_players, group.slice(0, 4).map(({ id }) => id));
      await call(staff, "paddle_stack_manage", [session, "call", 1, null, null, next_players]);
      const game = (await read()).courts[0].game!;
      assert.deepEqual(game.players, [0, 2, 1, 3].map((index) => group[index].name));
    });

    await t.test("session rankings follow finished scores and share the same live board with customers", async () => {
      const { rows: [{ today }] } = await db.query<{ today: string }>(
        "select ((now() at time zone 'Asia/Manila')::date)::text as today",
      );
      await db.query("update private.paddle_stack_sessions set play_date = play_date - 5, closed_at = now() where play_date = $1", [today]);
      const liveBoardId = (user: string = customer) => as(user, async () => (
        await db.query<{ live_board_id: string | null }>("select live_board_id from public.get_open_play_sessions($1)", [today])
      ).rows[0].live_board_id);
      assert.equal(await liveBoardId(), null);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      assert.equal(await liveBoardId(), session);
      assert.equal(await liveBoardId(""), null);
      const read = (user = "", staffView = false) => call<StackBoard | null>(user, "get_paddle_stack", [session, null, staffView]);
      assert.deepEqual((await read())?.rankings, { minimum_games: 3, players: [] });

      const names = ["Mika", "Jules", "Nico", "Bea", "Aya", "Paolo", "Lia", "Ren"];
      const ids = names.map(() => randomUUID());
      for (const [index, name] of names.entries()) {
        await call(staff, "paddle_stack_manage", [session, "check_in", null, ids[index], name]);
      }
      async function game(lineup: number[], teamA: number, teamB: number, finished = true) {
        const players = lineup.map((index) => ids[index]);
        const points = [...Array<number>(teamA).fill(1), ...Array<number>(teamB).fill(2)];
        const { rows: [{ id }] } = await db.query<{ id: string }>(
          `insert into private.paddle_stack_games (session_id, court_id, players, points, finished_at)
            values ($1, 1, $2, $3, case when $4::boolean then now() end) returning id`,
          [session, players, points, finished],
        );
        // Fix the fixture's teams after the automatic pairing trigger runs.
        await db.query("update private.paddle_stack_games set players = $1 where id = $2", [players, id]);
        return id;
      }
      await game([0, 1, 2, 3], 11, 8);
      await game([4, 5, 0, 2], 11, 7);
      await game([1, 3, 4, 5], 11, 7);
      await game([0, 3, 1, 5], 11, 9);
      await game([0, 6, 4, 7], 11, 6);
      await game([0, 4, 2, 5], 11, 6);
      await game([1, 2, 3, 5], 11, 9);
      const legacyZero = await game([0, 1, 3, 4], 0, 0);
      await call(staff, "paddle_stack_manage", [session, "leave", null, ids[3]]);
      const inProgress = await game([0, 1, 3, 4], 5, 5, false);

      const before = (await read())?.rankings;
      assert.deepEqual(before, (await read(staff, true))?.rankings);
      assert.deepEqual(before, (await read(customer, true))?.rankings);
      assert.deepEqual(before?.players.map(({ name, rank, wins, losses, draws, played, points_for, points_against }) =>
        [name, rank, wins, losses, draws, played, points_for, points_against]), [
        ["Mika", 1, 4, 1, 0, 5, 51, 40],
        ["Jules", 2, 3, 1, 0, 4, 42, 35],
        ["Bea", 3, 2, 2, 0, 4, 39, 38],
        ["Aya", 4, 2, 2, 0, 4, 35, 35],
        ["Nico", 5, 1, 3, 0, 4, 32, 42],
        ["Paolo", 6, 1, 4, 0, 5, 42, 51],
        ["Lia", null, 1, 0, 0, 1, 11, 6],
        ["Ren", null, 0, 1, 0, 1, 6, 11],
      ]);
      assert.equal((await read())?.player_stats, undefined);
      assert.equal((await read())?.results.length, 0);
      assert.ok(!(await read(staff, true))?.results.some(({ id }) => id === legacyZero));

      await call(staff, "paddle_stack_score", [session, inProgress, 0, "finish"]);
      const after = (await read())?.rankings;
      assert.deepEqual(after, (await read(staff, true))?.rankings);
      assert.equal(after?.players.find(({ name }) => name === "Bea")?.draws, 1);
      assert.equal(after?.players.find(({ name }) => name === "Bea")?.played, 5);
      assert.deepEqual(after?.players.map(({ name }) => name), ["Mika", "Jules", "Bea", "Aya", "Nico", "Paolo", "Lia", "Ren"]);

      await call(staff, "paddle_stack_manage", [session, "close"]);
      assert.equal(await liveBoardId(), null);
      assert.deepEqual((await read())?.rankings, after);
      await db.query("update private.paddle_stack_sessions set play_date = play_date - 6 where id = $1", [session]);
      assert.equal(await read(), null);
      assert.deepEqual((await read(staff, true))?.rankings, after);
      const nextSession = await call<string>(staff, "paddle_stack_open", [0, 24]);
      assert.deepEqual((await call<StackBoard>("", "get_paddle_stack", [nextSession])).rankings, { minimum_games: 3, players: [] });
    });

    await t.test("only owners and managers can reopen a manually closed session before its scheduled end", async () => {
      const manager = randomUUID(), owner = randomUUID();
      await db.query("insert into auth.users(id, email) values ($1,'reopen-manager@example.test'), ($2,'reopen-owner@example.test')", [manager, owner]);
      await db.query("insert into public.staff_members(user_id, role) values ($1,'manager'), ($2,'owner')", [manager, owner]);
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const manage = (action: string, ...args: unknown[]) =>
        call<string | null>(staff, "paddle_stack_manage", [session, action, ...args]);
      const read = (user: string, key: string | null = null) =>
        call<StackBoard | null>(user, "get_paddle_stack", [session, key, true]);
      const reopen = (actor: string, closedAt: string) =>
        call(actor, "paddle_stack_reopen", [session, closedAt]);

      const queued = players.slice(0, 5).map(({ name }) => ({ id: randomUUID(), name }));
      for (const player of queued) await manage("check_in", null, player.id, player.name);
      await manage("call", 1, null, null, (await read(manager))?.next_players);
      const game = (await read(manager))!.courts[0].game!;
      const oldScorer = await manage("assign", 1);
      assert.equal((await read("", oldScorer))?.score_court, 1);
      await call(staff, "paddle_stack_score", [session, game.id, 0, "point_a"]);
      await call(staff, "paddle_stack_score", [session, game.id, 1, "finish"]);
      await manage("pause", null, queued[4].id);
      const before = (await read(manager))!;
      assert.equal(before.reopen_closed_at, undefined);

      await manage("close");
      const closed = (await read(manager))!;
      const closedAt = closed.reopen_closed_at!;
      assert.ok(closedAt);
      assert.deepEqual(closed.waiting, []);
      assert.equal((await read(staff))?.reopen_closed_at, undefined);
      assert.equal((await read(customer))?.reopen_closed_at, undefined);
      assert.equal((await read("", oldScorer))?.reopen_closed_at, undefined);
      assert.equal((await read("", oldScorer))?.score_court, null);
      await assert.rejects(() => reopen("", closedAt), /permission denied/);
      await assert.rejects(() => reopen(customer, closedAt), /staff access/);
      await assert.rejects(() => reopen(staff, closedAt), /Manager authorization/);

      await reopen(manager, closedAt);
      const reopened = (await read(manager))!;
      assert.equal(reopened.status, "playing");
      assert.equal(reopened.opening_shuffle_pending, false);
      assert.equal(reopened.reopen_closed_at, undefined);
      assert.deepEqual(reopened.waiting, before.waiting);
      assert.deepEqual(reopened.resting, before.resting);
      assert.deepEqual(reopened.next_players, before.next_players);
      assert.deepEqual(reopened.rankings, before.rankings);
      assert.deepEqual(reopened.results, before.results);
      assert.equal((await read("", oldScorer))?.score_court, null);

      const newScorer = await manage("assign", 1);
      await reopen(owner, closedAt);
      assert.equal((await read("", newScorer))?.score_court, 1);
      await manage("close");
      const nextClosedAt = (await read(owner))!.reopen_closed_at!;
      assert.ok(nextClosedAt);
      assert.notEqual(nextClosedAt, closedAt);
      await assert.rejects(() => reopen(owner, closedAt), /session was closed again/);

      await db.query("update public.venue_settings set schedule_config = $1", [JSON.stringify({ weekly: [], overrides: [] })]);
      await assert.rejects(() => reopen(owner, nextClosedAt), /no longer on the schedule/);
      assert.equal((await read(owner))?.status, "closed");
      await db.query("update public.venue_settings set schedule_config = $1", [JSON.stringify(schedule)]);
      await reopen(owner, nextClosedAt);
      assert.equal((await read(owner))?.status, "playing");

      await manage("close");
      const lastClosedAt = (await read(owner))!.reopen_closed_at!;
      await db.query("update private.paddle_stack_sessions set play_date = play_date - 7 where id = $1", [session]);
      assert.equal((await read(owner))?.reopen_closed_at, undefined);
      await assert.rejects(() => reopen(owner, lastClosedAt), /scheduled session has ended/);
      await db.query("update private.paddle_stack_sessions set closed_at = null where id = $1", [session]);
      assert.equal((await read(owner))?.status, "closed");
      assert.equal((await read(owner))?.reopen_closed_at, undefined);
      await assert.rejects(() => reopen(owner, lastClosedAt), /scheduled session has ended/);
    });
    await t.test("staff link check-ins to confirmed accounts and only finished matches count toward each player's record", async () => {
      const first = randomUUID();
      const second = randomUUID();
      const unconfirmed = randomUUID();
      await db.query(`insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
        values ($1, 'mika.one@example.test', now(), '{"full_name":"Mika One"}'),
          ($2, 'mika.two@example.test', now(), '{"full_name":"Mika Two"}'),
          ($3, 'mika.pending@example.test', null, '{"full_name":"Mika Pending"}')`, [first, second, unconfirmed]);
      await db.query("insert into public.player_profiles(user_id, nickname, skill_level) values ($1, 'Mika One', 'advanced')", [first]);
      await db.query("update private.paddle_stack_sessions set play_date = play_date - 14, closed_at = now() where play_date = (now() at time zone 'Asia/Manila')::date");
      const session = await call<string>(staff, "paddle_stack_open", [0, 24]);
      const search = (query: string) => as(staff, async () =>
        (await db.query<{ id: string; email: string; checked_in: boolean; return_queue_number: string | null }>(
          "select * from public.paddle_stack_find_accounts($1, $2)", [session, query],
        )).rows);
      const add = (user: string, returnQueueNumber: string | null = null) =>
        call<boolean>(staff, "paddle_stack_check_in_account", [session, user, returnQueueNumber]);
      const read = (staffView = false) => call<StackBoard>(staffView ? staff : "", "get_paddle_stack", [session, null, staffView]);
      const record = (user: string) => call(user, "paddle_stack_my_match_record");
      const home = (user: string) => call<PlayerOpenPlay>(user, "paddle_stack_player_home");
      const zero = { played: 0, wins: 0, losses: 0 };

      const accounts = await search("Mika");
      assert.deepEqual(accounts.map(({ id }) => id), [first, second]);
      assert.ok(accounts.every(({ email }) => email === "m•••@e•••"));
      assert.deepEqual((await search("MIKA.ONE@example.test")).map(({ email }) => email), ["mika.one@example.test"]);
      await assert.rejects(() => as(customer, () => db.query(
        "select * from public.paddle_stack_find_accounts($1, 'Mika')", [session],
      )), /staff access/);
      await assert.rejects(() => call(customer, "paddle_stack_check_in_account", [session, first]), /staff access/);
      await assert.rejects(() => record(""), /permission denied/);
      await assert.rejects(() => home(""), /permission denied/);
      await assert.rejects(() => add(unconfirmed), /confirmed player account/);

      assert.equal(await add(first), true);
      assert.equal(await add(first), false);
      assert.equal((await search("Mika One"))[0].checked_in, true);
      assert.equal(await add(second), true);
      const { id: playerId, skill_level } = (await read(true)).waiting[0];
      assert.equal(skill_level, "advanced");
      assert.deepEqual((await read()).waiting[0], { id: playerId, name: "Mika One" });
      assert.equal((await read()).checked_in, 2);
      assert.deepEqual(await record(first), zero);
      // The linked walk-ins have no reservations or online payments.
      assert.deepEqual((await home(first)).queue.map(({ session_id, status, position }) => [session_id, status, position]),
        [[session, "opening", null]]);
      assert.deepEqual((await home(customer)).queue, []);
      assert.deepEqual((await home(first)).matches, []);

      const guests = [randomUUID(), randomUUID()];
      for (const [index, id] of guests.entries()) {
        await call(staff, "paddle_stack_manage", [session, "check_in", null, id, index ? "Guest" : "Mika One"]);
      }
      await assert.rejects(() => add(customer), /confirmed player account/);
      assert.deepEqual((await home(customer)).queue, []);
      await call(staff, "paddle_stack_manage", [session, "call", 1, null, null, (await read(true)).next_players]);
      const game = (await read(true)).courts[0].game!;
      const onCourt = await home(first);
      assert.equal(onCourt.queue[0].status, "playing");
      assert.equal(onCourt.queue[0].court_name, (await read(true)).courts[0].name);
      assert.equal(onCourt.matches[0].game.id, game.id);
      assert.deepEqual(await home(customer), { matches: onCourt.matches, queue: [] });
      const { rows: [lineup] } = await db.query<{ players: string[] }>(
        "select players from private.paddle_stack_games where id = $1", [game.id],
      );
      const point = lineup.players.indexOf(playerId) < 2 ? "point_a" : "point_b";
      await call(staff, "paddle_stack_score", [session, game.id, 0, point]);
      assert.deepEqual(await record(first), zero);
      await call(staff, "paddle_stack_score", [session, game.id, 1, "finish"]);
      assert.deepEqual(await record(first), { played: 1, wins: 1, losses: 0 });
      assert.deepEqual(await record(customer), zero);
      assert.equal((await home(first)).queue[0].status, "next");
      assert.deepEqual((await home(first)).matches, []);

      const beforeCancel = await read(true);
      await call(staff, "paddle_stack_manage", [session, "call", 1, null, null, beforeCancel.next_players]);
      const called = (await read(true)).courts[0].game!;
      const score = (user: string, revision: number, action: string, key?: string) =>
        call(user, "paddle_stack_score", [session, called.id, revision, action, key ?? null]);
      const scorer = await call<string>(staff, "paddle_stack_manage", [session, "assign", 1]);
      await assert.rejects(() => score("", 0, "cancel", scorer), /Staff access is required/);
      await assert.rejects(() => score(staff, 0, "finish"), /Add a point before finishing/);
      await score("", 0, "point_a", scorer);
      await assert.rejects(() => score(staff, 0, "cancel"), /game changed/);
      await score(staff, 1, "cancel");
      await assert.rejects(() => score(staff, 1, "cancel"), /game changed/);
      const afterCancel = await read(true);
      assert.deepEqual(afterCancel.waiting, beforeCancel.waiting);
      assert.deepEqual(afterCancel.results, beforeCancel.results);
      assert.deepEqual(afterCancel.rankings, beforeCancel.rankings);
      assert.deepEqual(afterCancel.player_stats, beforeCancel.player_stats);
      assert.equal(afterCancel.courts[0].game?.id, game.id);
      assert.deepEqual((await home(first)).matches, []);
      assert.deepEqual(await record(first), { played: 1, wins: 1, losses: 0 });
      const { rows: [voided] } = await db.query(
        "select voided_at is not null and finished_at is not null as voided, points from private.paddle_stack_games where id = $1",
        [called.id],
      );
      assert.deepEqual(voided, { voided: true, points: [1] });

      const laterArrival = randomUUID();
      await call(staff, "paddle_stack_manage", [session, "check_in", null, laterArrival, "Late Guest"]);
      for (const id of [guests[0], guests[1], laterArrival]) {
        await call(staff, "paddle_stack_manage", [session, "pause", null, id]);
      }
      assert.equal((await home(first)).queue[0].status, "waiting");
      assert.ok((await home(first)).queue[0].position);
      await call(staff, "paddle_stack_manage", [session, "pause", null, playerId]);
      assert.equal((await home(first)).queue[0].status, "resting");
      await call(staff, "paddle_stack_manage", [session, "leave", null, playerId]);
      assert.deepEqual((await home(first)).queue, []);
      await assert.rejects(() => add(first), /check-in changed/);
      const [{ return_queue_number: returnQueueNumber }] = await search("Mika One");
      assert.ok(returnQueueNumber);
      assert.equal(await add(first, returnQueueNumber), true);
      assert.equal(await add(first, returnQueueNumber), false);
      assert.equal((await read(true)).waiting.at(-1)?.id, playerId);
      assert.deepEqual(await record(first), { played: 1, wins: 1, losses: 0 });

      await call(staff, "paddle_stack_manage", [session, "close"]);
      assert.deepEqual((await home(first)).queue, []);
      await assert.rejects(() => add(first), /session is closed/);
      await db.query("update private.paddle_stack_sessions set play_date = play_date - 15 where id = $1", [session]);
      const nextSession = await call<string>(staff, "paddle_stack_open", [0, 24]);
      assert.equal(await call(staff, "paddle_stack_check_in_account", [nextSession, first]), true);
      assert.deepEqual(await record(first), { played: 1, wins: 1, losses: 0 });
      assert.deepEqual((await call<StackBoard>("", "get_paddle_stack", [nextSession])).rankings?.players, []);
      await db.query("delete from auth.users where id = $1", [first]);
      assert.deepEqual(await record(first), zero);
    });
    await t.test("final results show linked profiles, award tied champions, and limit kudos to participants", async () => {
      const manager = randomUUID(), first = randomUUID(), second = randomUUID(), voter = randomUUID();
      const avatar = "data:image/webp;base64,AAAA";
      const cover = "data:image/webp;base64,AAAB";
      await db.query(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
        values ($1, 'awards-manager@example.test', now(), '{"full_name":"Awards Manager"}'),
          ($2, 'jules@example.test', now(), '{"full_name":"Jules"}'),
          ($3, 'ana@example.test', now(), '{"full_name":"Ana"}'),
          ($4, 'sam@example.test', now(), '{"full_name":"Sam"}')`, [manager, first, second, voter]);
      await db.query(`insert into public.player_profiles(user_id, bio, skill_level, playing_hand, avatar_data, cover_data)
        values ($1, 'Weekend doubles', 'advanced', 'left', $2, $3)`, [first, avatar, cover]);
      await db.query("insert into public.staff_members(user_id, role) values ($1, 'manager')", [manager]);
      await db.query("update private.paddle_stack_sessions set play_date = play_date - 20, closed_at = now() where play_date = (now() at time zone 'Asia/Manila')::date");
      const session = await call<string>(manager, "paddle_stack_open", [0, 24]);
      const manage = (action: string, ...args: unknown[]) =>
        call<string | null>(manager, "paddle_stack_manage", [session, action, ...args]);
      const results = (actor = "") => call<StackFinalResults | null>(actor, "paddle_stack_final_results", [session]);
      const monitorAvatars = (actor = "") =>
        call<Record<string, string>>(actor, "paddle_stack_monitor_avatars", [session]);
      const viewProfile = (actor: string, player: string, targetSession = session) =>
        call<PlayerResultProfile | null>(actor, "paddle_stack_result_profile", [targetSession, player]);
      const recordVisit = (actor: string, player: string, targetSession = session) =>
        call(actor, "record_player_profile_visit", [targetSession, player]);
      const visits = async (actor: string) => Number(await call(actor, "my_player_profile_visit_count"));
      const recognition = (actor: string, titles = true) =>
        call<PlayerRecognition>(actor, "paddle_stack_my_recognition", [titles]);
      const kudos = (actor: string, player: string, finalAt: string, give = true) =>
        call<{ given: boolean; kudos: number }>(actor, "paddle_stack_set_kudos", [session, player, finalAt, give]);

      for (const id of [first, second, voter]) await call(staff, "paddle_stack_check_in_account", [session, id]);
      const guest = randomUUID();
      await manage("check_in", null, guest, "Jules");
      const live = await call<StackBoard>(manager, "get_paddle_stack", [session, null, true]);
      const [winner, partner, opponent] = live.waiting.map((player) => player.id);
      assert.deepEqual(await monitorAvatars(), {});
      for (let game = 0; game < 3; game++) {
        const { rows: [{ id }] } = await db.query<{ id: string }>(
          `insert into private.paddle_stack_games (session_id, court_id, players, points, finished_at)
            values ($1, 1, $2, '{1,1,1,2}', now()) returning id`, [session, live.waiting.map((player) => player.id)],
        );
        // Keep the intended fixture teams after the automatic balancing trigger runs.
        await db.query("update private.paddle_stack_games set players = $1 where id = $2", [live.waiting.map((player) => player.id), id]);
      }
      assert.equal(await results(voter), null);
      assert.equal(await viewProfile(voter, winner), null);
      await recordVisit(voter, winner);
      assert.equal(await visits(first), 0);
      assert.deepEqual(await monitorAvatars(), { [winner]: avatar });
      assert.deepEqual(await recognition(first), { latest_session: null, titles: [], total_kudos: 0 });
      await manage("close");

      const final = (await results(voter))!;
      assert.ok(final.rankings.players.some((player) => player.id === guest && player.name === "Jules"));
      assert.deepEqual(final.player_avatars, { [winner]: avatar });
      assert.deepEqual((await results())?.player_avatars, final.player_avatars);
      assert.deepEqual(new Set(final.profile_player_ids), new Set([winner, partner, opponent]));
      const winnerProfile = {
        nickname: "Jules", bio: "Weekend doubles", skill_level: "advanced", playing_hand: "left",
        avatar_data: avatar, cover_data: cover,
        session_date: final.play_date,
        session_record: { rank: 1, played: 3, wins: 3, losses: 0, draws: 0, points_for: 9, points_against: 3 },
      };
      assert.deepEqual(await viewProfile("", winner), { ...winnerProfile, can_record_visit: false });
      assert.deepEqual(await viewProfile(first, winner), { ...winnerProfile, can_record_visit: false });
      assert.deepEqual(await viewProfile(voter, winner), { ...winnerProfile, can_record_visit: true });
      assert.equal(await visits(first), 0);
      await assert.rejects(() => recordVisit("", winner), /permission denied/);
      await assert.rejects(() => visits(""), /permission denied/);
      await recordVisit(first, winner);
      await recordVisit(voter, guest);
      await recordVisit(voter, winner, randomUUID());
      assert.equal(await visits(first), 0);
      await recordVisit(voter, winner);
      await recordVisit(voter, winner);
      assert.equal(await visits(first), 1);
      assert.equal(await visits(voter), 0);
      await db.query(`update private.player_profile_visits set visit_date = visit_date - 1
        where profile_user_id = $1 and viewer_user_id = $2`, [first, voter]);
      await recordVisit(voter, winner);
      await recordVisit(second, winner);
      assert.equal(await visits(first), 3);
      assert.equal((await viewProfile(voter, partner))?.nickname, "Ana");
      assert.equal((await viewProfile(voter, partner))?.avatar_data, null);
      assert.equal(await viewProfile(voter, guest), null);
      assert.equal(await viewProfile(voter, winner, randomUUID()), null);
      assert.deepEqual(new Set(final.champions.map((champion) => champion.player_id)), new Set([winner, partner]));
      assert.ok(final.champions.every((champion) => champion.can_give && !champion.given && champion.kudos === 0));
      assert.ok((await results())?.champions.every((champion) => !champion.can_give));
      assert.equal((await recognition(first)).titles[0].session_id, session);
      assert.equal((await recognition(second)).titles[0].session_id, session);
      assert.equal((await recognition(voter, false)).latest_session?.session_id, session);
      assert.deepEqual((await recognition(voter)).titles, []);

      await assert.rejects(() => kudos("", winner, final.finalized_at), /permission denied/);
      await assert.rejects(() => kudos(customer, winner, final.finalized_at), /Only players checked into/);
      await assert.rejects(() => kudos(first, winner, final.finalized_at), /another player/);
      await assert.rejects(() => kudos(first, opponent, final.finalized_at), /first place/);
      assert.deepEqual(await kudos(voter, winner, final.finalized_at), { given: true, kudos: 1 });
      assert.deepEqual(await kudos(voter, winner, final.finalized_at), { given: true, kudos: 1 });
      assert.deepEqual(await kudos(second, winner, final.finalized_at), { given: true, kudos: 2 });
      assert.deepEqual((await results(voter))?.rankings, final.rankings);
      const received = await recognition(first);
      assert.equal(received.total_kudos, 2);
      assert.equal(received.titles[0].kudos_received, 2);
      assert.equal((await recognition(second)).total_kudos, 0);
      assert.equal((await recognition(voter)).total_kudos, 0);
      assert.deepEqual(await kudos(voter, winner, final.finalized_at, false), { given: false, kudos: 1 });
      assert.equal((await recognition(first)).titles[0].kudos_received, 1);

      await call(manager, "paddle_stack_reopen", [session, final.finalized_at]);
      assert.equal(await results(voter), null);
      assert.equal(await viewProfile(voter, winner), null);
      assert.deepEqual((await recognition(first)).titles, []);
      await assert.rejects(() => kudos(voter, winner, final.finalized_at), /results changed/);
      await manage("close");
      const closedAgain = (await results(voter))!;
      assert.ok(closedAgain.champions.every((champion) => champion.kudos === 0));
      assert.equal((await recognition(first)).total_kudos, 0);
      await assert.rejects(() => kudos(voter, winner, final.finalized_at), /results changed/);

      await db.query("update private.paddle_stack_sessions set play_date = play_date - 21 where id = $1", [session]);
      assert.equal(await results(), null);
      const missed = (await results(customer))!;
      assert.equal(missed.session_id, session);
      assert.deepEqual(missed.rankings, final.rankings);
      assert.deepEqual(missed.profile_player_ids, []);
      assert.equal(missed.matches?.length, 3);
      assert.ok(missed.matches?.every((match) => match.team_a === 3 && match.team_b === 1));
      assert.ok(missed.champions.every((champion) => !champion.can_give));
      await assert.rejects(() => call("", "paddle_stack_session_history"), /permission denied/);
      const history = (actor: string) => call<SessionHistory>(actor, "paddle_stack_session_history", [1]);
      assert.deepEqual((await history(customer)).sessions.find((item) => item.session_id === session), {
        session_id: session, play_date: missed.play_date, start_hour: 0, end_hour: 24,
        player_count: 4, match_count: 3, attended: false,
      });
      assert.equal((await history(voter)).sessions.find((item) => item.session_id === session)?.attended, true);
      assert.deepEqual(await monitorAvatars(), {});
      assert.deepEqual(await monitorAvatars(voter), {});
      assert.equal(await viewProfile("", winner), null);
      assert.equal(await viewProfile(customer, winner), null);
      const pastProfile = { ...winnerProfile, session_date: missed.play_date, can_record_visit: true };
      assert.deepEqual(await viewProfile(manager, winner), pastProfile);
      assert.deepEqual(await viewProfile(voter, winner), pastProfile);
      await recordVisit(customer, winner);
      assert.equal(await visits(first), 3);
      await recordVisit(manager, winner);
      assert.equal(await visits(first), 4);
      assert.equal((await results(voter))?.session_id, session);
      assert.deepEqual((await results(voter))?.player_avatars, final.player_avatars);
      await as(first, () => db.query("update public.player_profiles set avatar_data = null where user_id = $1", [first]));
      assert.deepEqual((await results(voter))?.player_avatars, {});
      assert.equal((await recognition(first)).titles[0].session_id, session);
      assert.deepEqual(await kudos(voter, winner, closedAgain.finalized_at), { given: true, kudos: 1 });
      assert.equal((await recognition(first)).total_kudos, 1);
      await db.query("delete from auth.users where id = $1", [first]);
      assert.equal(await viewProfile(voter, winner), null);
      assert.ok(!(await results(voter))?.profile_player_ids?.includes(winner));
    });

    await t.test("profile name changes follow the latest completed result for the linked player", async () => {
      const account = randomUUID();
      await db.query("insert into auth.users(id, email, email_confirmed_at) values ($1, 'renamed@example.test', now())", [account]);

      async function finishedSession(daysAgo: number, voided = false) {
        const { rows: [{ id: session }] } = await db.query<{ id: string }>(`
          insert into private.paddle_stack_sessions(play_date, start_hour, end_hour, closed_at)
          values ((now() at time zone 'Asia/Manila')::date - $1::int, 9, 11, now()) returning id`, [daysAgo]);
        await db.query("insert into private.paddle_stack_courts(session_id, court_id, name) values ($1, 1, 'Court 1')", [session]);
        const players = Array.from({ length: 4 }, () => randomUUID());
        await db.query(`insert into private.paddle_stack_players(id, session_id, user_id, name)
          select player.id, $1, case when player.position = 1 then $2::uuid end,
            case when player.position <= 2 then 'Original Name' else 'Guest ' || player.position end
          from unnest($3::uuid[]) with ordinality as player(id, position)`, [session, account, players]);
        await db.query(`insert into private.paddle_stack_games(session_id, court_id, players, points, finished_at, voided_at)
          values ($1, 1, $2, '{1,1,2}', now(), case when $3 then now() end)`, [session, players, voided]);
        return { session, player: players[0], guest: players[1] };
      }

      const standings = async (session: string) =>
        (await call<StackFinalResults>(account, "paddle_stack_final_results", [session])).rankings.players;
      const saveName = (name: string) => as(account, () => db.query(`insert into public.player_profiles(user_id, nickname)
        values ($1, $2) on conflict (user_id) do update set nickname = excluded.nickname`, [account, name]));

      const older = await finishedSession(80);
      const latest = await finishedSession(79);
      const canceled = await finishedSession(78, true);
      const original = (await standings(latest.session)).find((player) => player.id === latest.player)!;
      assert.equal(original.name, "Original Name");

      await saveName("R");
      assert.deepEqual((await standings(latest.session)).find((player) => player.id === latest.player), { ...original, name: "R" });
      const fullName = "A full profile name that exceeds forty characters";
      await saveName(fullName);
      assert.deepEqual((await standings(latest.session)).find((player) => player.id === latest.player), { ...original, name: fullName });
      assert.equal((await standings(latest.session)).find((player) => player.id === latest.guest)?.name, "Original Name");
      assert.equal((await standings(older.session)).find((player) => player.id === older.player)?.name, "Original Name");
      assert.deepEqual(await standings(canceled.session), []);
      assert.equal(await call(account, "paddle_stack_result_profile", [canceled.session, canceled.player]), null);

      const newest = await finishedSession(77);
      await saveName("Newest Name");
      assert.equal((await standings(newest.session)).find((player) => player.id === newest.player)?.name, "Newest Name");
      assert.equal((await standings(latest.session)).find((player) => player.id === latest.player)?.name, fullName);
    });

    await t.test("monthly rankings combine finalized sessions by account and preserve shared places", async (monthlyTest) => {
      const [first, second, newcomer] = Array.from({ length: 3 }, () => randomUUID());
      const firstAvatar = "data:image/webp;base64,AAAA";
      const newcomerAvatar = "data:image/webp;base64,AAAB";
      await db.query("insert into auth.users(id, email) values ($1, 'monthly-first@example.test'), ($2, 'monthly-second@example.test'), ($3, 'monthly-new@example.test')",
        [first, second, newcomer]);
      await db.query("insert into public.player_profiles(user_id, nickname, avatar_data) values ($1, 'Updated Name', $2), ($3, 'New Player', $4)",
        [first, firstAvatar, newcomer, newcomerAvatar]);

      async function addSession(date: string, count: number, open = false, voided = false) {
        const { rows: [{ id: session }] } = await db.query<{ id: string }>(`
          insert into private.paddle_stack_sessions(play_date, start_hour, end_hour, closed_at)
          values ($1, 9, 11, case when $2 then null else now() end) returning id`, [date, open]);
        await db.query("insert into private.paddle_stack_courts(session_id, court_id, name) values ($1, 1, 'Court 1')", [session]);
        const players = Array.from({ length: 4 }, () => randomUUID());
        for (const [index, player] of players.entries()) {
          await db.query("insert into private.paddle_stack_players(id, session_id, user_id, name) values ($1, $2, $3, $4)",
            [player, session, [first, second, newcomer][index] ?? null, ["Original Name", "Doubles Partner", "New Player", "Original Name"][index]]);
        }
        for (let index = 0; index < count; index++) {
          const { rows: [{ id }] } = await db.query<{ id: string }>(`
            insert into private.paddle_stack_games(session_id, court_id, players, points, finished_at, voided_at)
            values ($1, 1, $2, '{1,1,1,2}', now(), case when $3 then now() end) returning id`, [session, players, voided]);
          await db.query("update private.paddle_stack_games set players = $1 where id = $2", [players, id]);
        }
        if (open) {
          await db.query("insert into private.paddle_stack_games(session_id, court_id, players) values ($1, 1, $2)", [session, players]);
        }
        return session;
      }

      const firstSession = await addSession("2020-01-01", 6);
      const month = (actor: string = first, date = "2020-01-15") => call<MonthlyLeaderboard>(actor, "paddle_stack_monthly_leaderboard", [date]);
      await assert.rejects(() => month(""), /permission denied/);
      const qualifying = (await month()).players;
      assert.ok(qualifying.every((player) => player.place === null));
      assert.equal(qualifying.find((player) => player.name === "New Player")?.avatar_data, newcomerAvatar);
      await addSession("2020-01-29", 1);
      await addSession("2020-01-30", 1, true);
      await addSession("2020-01-31", 1, false, true);
      await addSession("2020-02-01", 1);
      const standing = await month();
      assert.equal(standing.month, "2020-01-01");
      assert.equal(standing.first_month, "2020-01-01");
      assert.equal(standing.players.length, 3);
      assert.deepEqual(standing.players.map(({ place }) => place), [1, 1, 3]);
      const me = standing.players.find((player) => player.is_you)!;
      assert.equal(me.name, "Updated Name");
      assert.equal(me.avatar_data, firstAvatar);
      assert.equal(standing.players.find((player) => player.place === 3)?.avatar_data, newcomerAvatar);
      assert.equal(standing.players.find((player) => player.name === "Doubles Partner")?.avatar_data, null);
      assert.equal(me.wins, 7);
      assert.equal(me.played, 7);
      assert.equal(me.sessions, 2);
      assert.equal(me.point_difference, 14);
      assert.equal((await month(first, "2020-02-01")).players.find((player) => player.is_you)?.played, 1);
      assert.equal((await call<StackFinalResults>(customer, "paddle_stack_final_results", [firstSession])).matches?.length, 6);

      monthlyTest.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-17T08:00:00Z") });
      try {
        const november = await month(first, "2026-11-01");
        assert.equal(november.minimum_matches, 6);
        assert.equal(november.minimum_sessions, 2);

        await addSession("2026-12-02", 6);
        await addSession("2026-12-03", 6);
        await addSession("2026-12-04", 6);
        const fourthSession = await addSession("2026-12-05", 7);
        const currentMonth = () => call<MonthlyLeaderboard>(first, "paddle_stack_monthly_leaderboard");
        function myStanding({ players }: MonthlyLeaderboard) {
          const player = players.find(({ is_you }) => is_you);
          assert.ok(player);
          return { played: player.played, sessions: player.sessions, place: player.place };
        }
        const fourSessions = await currentMonth();
        assert.equal(fourSessions.month, "2026-12-01");
        assert.equal(fourSessions.minimum_matches, 25);
        assert.equal(fourSessions.minimum_sessions, 5);
        assert.deepEqual(myStanding(fourSessions), { played: 25, sessions: 4, place: null });

        const { rows: voidedMatches } = await db.query<{ id: string }>(`
          update private.paddle_stack_games set voided_at = now()
          where id in (select id from private.paddle_stack_games where session_id = $1 order by id limit 2)
          returning id`, [fourthSession]);
        await addSession("2026-12-06", 1);
        const oneMatchShort = await currentMonth();
        assert.deepEqual(myStanding(oneMatchShort), { played: 24, sessions: 5, place: null });

        await db.query("update private.paddle_stack_games set voided_at = null where id = $1", [voidedMatches[0].id]);
        const qualified = await currentMonth();
        assert.deepEqual(myStanding(qualified), { played: 25, sessions: 5, place: 1 });
        assert.equal((await month()).players.find((player) => player.is_you)?.place, 1);
      } finally {
        monthlyTest.mock.timers.reset();
      }
    });
  } finally {
    await db.close();
  }
});
