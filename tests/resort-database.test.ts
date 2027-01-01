import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { resortQuote, type ResortPackage } from "../src/lib/resort";

test("resort stays exclusively reserve their dates and guest courts retain independent pricing and payment", async (t) => {
  const db = new PGlite({ extensions: { btree_gist } });
  const customer = randomUUID(), other = randomUUID(), staff = randomUUID();
  async function as<T>(user: string, query: () => Promise<T>) {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
    await db.exec(user ? "set role authenticated" : "set role anon");
    try { return await query(); } finally { await db.exec("reset role"); }
  }
  async function call<T>(user: string, name: string, args: unknown[] = []) {
    return as(user, async () => {
      const params = args.map((_, index) => `$${index+1}`).join(", ");
      return (await db.query<{ result: T }>(`select public.${name}(${params}) as result`, args)).rows[0].result;
    });
  }
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; create schema storage; create schema extensions;
      set search_path = public, extensions;
      grant usage on schema public, auth, storage to anon, authenticated;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant select, insert, update on storage.objects to anon, authenticated;
      grant delete on storage.objects to authenticated;
      alter default privileges grant execute on functions to anon, authenticated;
      alter default privileges grant all on tables to anon, authenticated;
    `);
    for (const migration of (await readdir("supabase/migrations")).filter(n => n.endsWith(".sql")).sort()) {
      await db.exec(await readFile(`supabase/migrations/${migration}`, "utf8"));
    }
    await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'customer@example.test',now()),($2,'other@example.test',now()),($3,'owner@example.test',now())", [customer, other, staff]);
    await db.query("insert into public.staff_members(user_id,role) values($1,'owner')", [staff]);
    const schedule = { weekly: [{id:"court",days:[1,2,3,4,5,6,7],start:7,end:18,kind:"court",rate:150,capacity:8},{id:"open",days:[1,2,3,4,5,6,7],start:18,end:22,kind:"open_play",rate:150,capacity:12}],overrides:[] };
    await db.query("update public.venue_settings set gcash_name='Casa',gcash_qr_url='https://example.test/qr.png',booking_enabled=true, equipment_rental_price=50,equipment_rental_hourly=true,schedule_config=$1", [JSON.stringify(schedule)]);
    await db.exec("update public.membership_settings set details=null");
    await db.exec(await readFile("supabase/configure-casa-anastacia.sql", "utf8"));
    const membershipPrices = await db.query<{ id: boolean; price: number }>("select id,(details->>'price_cents')::int price from public.membership_settings order by id");
    assert.deepEqual(membershipPrices.rows,[{id:false,price:30000},{id:true,price:50000}]);
    assert.equal((await db.query<{ count:number }>("select count(*)::int as count from public.courts where active")).rows[0].count,1);
    assert.equal((await db.query<{ count:number }>("select count(*)::int as count from public.membership_settings where open_play_discount_enabled and open_play_discount_cents=3000 and open_play_member_floor_cents=12000")).rows[0].count,2);
    const dates = (await db.query<{a:string;b:string;c:string;d:string}>("select ((now() at time zone 'Asia/Manila')::date+2)::text a, ((now() at time zone 'Asia/Manila')::date+3)::text b, ((now() at time zone 'Asia/Manila')::date+4)::text c, ((now() at time zone 'Asia/Manila')::date+5)::text d")).rows[0];
    const packages = (await db.query<ResortPackage>("select * from public.resort_packages")).rows;
    const day = packages.find(p => p.name === "Day tour")!.id;
    const overnight = packages.find(p => p.name === "Overnight")!.id;
    assert.ok(packages.find(p => p.id === overnight)?.included_areas?.some(area => area.name === "Barkada room"));
    const reserve = (who: string, pkg: string, date: string, total: number, guests=25, hours=0, gas=false) => call<string>(who,"reserve_resort",[pkg,date,guests,hours,gas,"Test guest","09171234567",false,total]);
    await assert.rejects(() => reserve(customer, day, dates.a, 1150000, 30), /valid resort package/);
    for (const pkg of packages) {
      const updated = {...pkg, max_guests: 35, extra_guest_cents: 10000};
      await call(staff, "save_resort_package", [JSON.stringify(updated), pkg.revision]);
      const saved = (await db.query<ResortPackage>("select * from public.resort_packages where id=$1", [pkg.id])).rows[0];
      assert.equal(saved.max_guests, 35);
      assert.equal(saved.extra_guest_cents, 10000);
      const quote = resortQuote(saved, 30, 0, false);
      assert.equal(quote.additionalGuests, 5);
      assert.equal(quote.guestCents, 50000);
      assert.equal(quote.total, saved.price_cents + 50000);
    }
    await assert.rejects(() => reserve(customer, day, dates.a, 1210000, 36), /valid resort package/);
    const court = (who: string, date: string) => call<{id?:string;error?:string}>(who,"request_customer_booking_v2",["reserve_court",JSON.stringify({booking_date:date,court_id:1,start_hour:10,duration:2,customer_name:"Player",customer_phone:"09171234567",payment_option:"full",equipment_quantity:1,expected_total_cents:40000})]);
    const publicHold = await court(other, dates.c);
    assert.ok(publicHold.id, publicHold.error);
    await assert.rejects(() => reserve(customer, day, dates.c,1100000), /public court reservations/);
    await call(other,"request_customer_booking_v2",["cancel",JSON.stringify({booking_id:publicHold.id})]);
    const stay = await reserve(customer,overnight,dates.a,1360000,26,0,true);
    assert.equal(await call("", "is_resort_day_reserved",[dates.a]),true);
    assert.match((await court(other, dates.a)).error ?? "",/resort guests/);
    assert.equal(await call("", "is_resort_day_reserved",[dates.b]),true);
    assert.equal(await call("", "is_resort_day_reserved",[dates.c]),false);
    assert.equal(await call("", "is_resort_day_reserved",[dates.d]),false);
    const availability = (await db.query<{status:string;duration:number}>("select * from public.get_availability($1)",[dates.a])).rows;
    assert.ok(availability.length && availability.every(s => s.status === "blocked" && s.duration === 24));
    assert.ok((await db.query<{conflict:boolean}>("select * from public.get_open_play_sessions($1)",[dates.a])).rows.every(s => s.conflict));
    await assert.rejects(() => reserve(other, overnight,dates.a,1300000), /just reserved/);
    await assert.rejects(() => call(other,"reserve_resort_guest_court",[stay,1,dates.a,19,2,1,50000]), /confirmed resort/i);
    await call(customer,"submit_resort_payment",[stay,"RESORT123456"]);
    await call(staff,"staff_resort_action",[stay,"verify"]);
    await assert.rejects(() => call(staff,"reserve_resort",[day,dates.d,25,0,false,"Other guest","09171234567",true,1100000,"gcash","RESORT123456"]),/already recorded/);
    const payment = (await db.query<{paid_cents:number;kind:string}>("select paid_cents,kind from public.pos_sales where resort_booking_id=$1",[stay])).rows[0];
    assert.deepEqual(payment,{paid_cents:680000,kind:"resort"});
    const guest = await call<string>(customer,"reserve_resort_guest_court",[stay,1,dates.a,19,2,1,50000]);
    const guestRow = (await db.query<{total_amount:string;equipment_amount:string;resort_booking_id:string}>("select total_amount,equipment_amount,resort_booking_id from public.bookings where id=$1",[guest])).rows[0];
    assert.equal(Number(guestRow.total_amount),500);
    assert.equal(Number(guestRow.equipment_amount),100);
    assert.equal(guestRow.resort_booking_id,stay);
    const guestPayment = await call<{error?:string}>(customer,"request_customer_booking_v2",["payment",JSON.stringify({booking_id:guest,reference:"GUESTONLINE123456"})]);
    assert.equal(guestPayment.error,undefined);
    await call(staff,"staff_update_booking",[guest,"confirmed"]);
    assert.equal((await db.query<{paid_cents:number}>("select paid_cents from public.pos_sales where booking_id=$1",[guest])).rows[0].paid_cents,50000);
    await call(staff,"staff_resort_action",[stay,"balance","BALANCE123456","gcash"]);
    assert.equal((await db.query<{paid_cents:number}>("select paid_cents from public.resort_bookings where id=$1",[stay])).rows[0].paid_cents,1360000);

    await assert.rejects(() => call(customer,"reserve_resort_guest_court",[stay,1,dates.a,19,2,1,50000]), /reserved|overlap/i);
    await assert.rejects(() => call(staff,"staff_resort_action",[stay,"cancel"]), /linked court bookings/);
    await db.query("update public.bookings set status='cancelled' where id=$1",[guest]);
    await call(staff,"staff_resort_action",[stay,"cancel"]);
    assert.equal(await call("", "is_resort_day_reserved",[dates.a]),false);
    assert.equal(await call("", "is_resort_day_reserved",[dates.b]),false);
    const hold = await reserve(other,day,dates.c,1100000);
    await db.query("update public.resort_bookings set hold_expires_at=now()-interval '1 minute' where id=$1",[hold]);
    assert.equal(await call("", "is_resort_day_reserved",[dates.c]),false);
    await call(other,"expire_unpaid_holds");
    assert.equal((await db.query<{status:string}>("select status from public.resort_bookings where id=$1",[hold])).rows[0].status,"expired");
    const manual = await call<string>(staff,"reserve_resort",[day,dates.d,25,0,false,"Walk-in guest","09171234567",true,1100000,"gcash","MANUAL123456"]);
    const manualRow = (await db.query<{status:string;user_id:string|null;paid_cents:number}>("select status,user_id,paid_cents from public.resort_bookings where id=$1",[manual])).rows[0];
    assert.deepEqual(manualRow,{status:"confirmed",user_id:null,paid_cents:1100000});
    const manualCourt = await call<string>(staff,"reserve_resort_guest_court",[manual,1,dates.d,10,2,1,40000,"gcash","GUEST123456"]);
    assert.equal((await db.query<{status:string}>("select status from public.bookings where id=$1",[manualCourt])).rows[0].status,"confirmed");
    assert.ok((await db.query("select id from public.pos_sales where booking_id=$1",[manualCourt])).rows.length);
    // Public bookings are also checked by the database, independently of the UI.
    await assert.rejects(() => db.query("insert into public.bookings(user_id,court_id,booking_type,booking_date,start_hour,duration,participant_count,total_amount,payment_option,status,customer_name,customer_phone) values($1,1,'court',$2,9,1,1,150,'full','awaiting_payment','Player','09171234567')",[other,dates.d]), /resort guests/);
    await assert.rejects(() => call(staff,"staff_mark_booking_no_show",[manualCourt]), /start time has passed/);
    const pastDate = (await db.query<{date:string}>("select ((now() at time zone 'Asia/Manila')::date-1)::text date")).rows[0].date;
    const past = (await db.query<{id:string}>("insert into public.bookings(court_id,booking_type,booking_date,start_hour,duration,participant_count,total_amount,payment_option,status,customer_name,customer_phone) values(1,'court',$1,9,1,1,150,'full','confirmed','No-show guest','09171234567') returning id",[pastDate])).rows[0].id;
    await call(staff,"staff_mark_booking_no_show",[past]);
    const noShow = (await db.query<{status:string;marked:boolean}>("select status,no_show_at is not null as marked from public.bookings where id=$1",[past])).rows[0];
    assert.deepEqual(noShow,{status:"cancelled",marked:true});

    await t.test("only owners and managers can publish ordered photos or clean up unused uploads", async () => {
      const manager = randomUUID();
      const cashier = randomUUID();
      await db.query("insert into auth.users(id,email,email_confirmed_at) values ($1,'manager@example.test',now()),($2,'cashier@example.test',now())", [manager, cashier]);
      await db.query("insert into public.staff_members(user_id,role) values ($1,'manager'),($2,'cashier')", [manager, cashier]);
      const path = `${randomUUID()}.webp`;
      const photos = [{ path, caption: "Pool at sunset" }, { path: "/images/casa-recreation.webp", caption: "" }];
      const upload = (actor: string) => as(actor, () => db.query("insert into storage.objects(bucket_id,name) values ('resort-gallery',$1)", [path]));
      const save = (actor: string, items: unknown, revision: number) =>
        call<number>(actor, "save_resort_gallery", [JSON.stringify(items), revision]);
      const read = () => as("", async () => (await db.query("select photos,revision from public.resort_gallery")).rows[0]);
      const remove = () => as(staff, () => db.query("delete from storage.objects where bucket_id='resort-gallery' and name=$1 returning name", [path]));

      assert.deepEqual(await read(), { photos: null, revision: 0 });
      await assert.rejects(() => save("", photos, 0), /permission denied/);
      await assert.rejects(() => save(customer, photos, 0), /Only owners and managers/);
      await assert.rejects(() => save(cashier, photos, 0), /Only owners and managers/);
      await assert.rejects(() => upload(cashier), /row-level security/);
      await assert.rejects(() => save(staff, photos, 0), /not uploaded/);
      await assert.rejects(() => save(staff, [{ path: "https://example.test/wrong.jpg", caption: "" }], 0), /Check the gallery photos/);
      await upload(manager);
      assert.equal(await save(manager, photos, 0), 1);
      assert.deepEqual(await read(), { photos, revision: 1 });
      assert.equal((await remove()).rows.length, 0);
      await assert.rejects(() => save(staff, [...photos].reverse(), 0), /gallery has changed/);
      assert.equal(await save(staff, [...photos].reverse(), 1), 2);
      assert.deepEqual(await read(), { photos: [...photos].reverse(), revision: 2 });
      assert.equal(await save(staff, [], 2), 3);
      assert.deepEqual(await read(), { photos: [], revision: 3 });
      assert.equal((await remove()).rows.length, 1);
    });

    await t.test("package photos and descriptions belong to the booked revision", async () => {
      const path = `${randomUUID()}.webp`;
      await as(staff, () => db.query("insert into storage.objects(bucket_id,name) values ('resort-gallery',$1)", [path]));
      const areas = [{ name: "Pool", path, caption: "Outdoor pool" }, { name: "Kubo", path: null }];
      const pkg = (await db.query<ResortPackage>("select * from public.resort_packages where id=$1", [day])).rows[0];
      const update = (actor: string, revision: number, included_areas: unknown, description = "Outdoor areas only") =>
        call(actor, "save_resort_package", [JSON.stringify({ ...pkg, description, included_areas, exclusions: included_areas === areas ? "House" : "" }), revision]);
      await assert.rejects(() => update(staff, pkg.revision, areas), /no longer in the gallery/);
      await call(staff, "save_resort_gallery", [JSON.stringify([{ path, caption: "Pool" }]), 3]);
      await assert.rejects(() => update(customer, pkg.revision, areas));
      await assert.rejects(() => update(staff, pkg.revision, [{ name: "", path }]), /area names/);
      await assert.rejects(() => update(staff, pkg.revision, [{ name: "Pool", path, caption: "x".repeat(161) }]), /area names/);
      await assert.rejects(() => update(staff, pkg.revision, [...areas, areas[0]]), /each photo only once/);
      await update(staff, pkg.revision, areas);
      await call(staff, "save_resort_gallery", ["[]", 4]);
      const removePhoto = () => as(staff, () => db.query("delete from storage.objects where name=$1 returning name", [path]));
      assert.equal((await removePhoto()).rows.length, 0);
      const book = (revision: number) => call<string>(other, "reserve_resort_package",
        [day, revision, dates.a, 25, 0, false, "Test guest", "09171234567", false, pkg.price_cents]);
      await assert.rejects(() => book(pkg.revision), /package changed/);
      const id = await book(pkg.revision + 1);
      await update(staff, pkg.revision + 1, [], "Updated inclusions");
      const saved = await as(other, () => db.query("select included_areas, package_description, exclusions from public.resort_bookings where id=$1", [id]));
      assert.deepEqual(saved.rows[0], { included_areas: areas, package_description: "Outdoor areas only", exclusions: "House" });
      assert.equal((await removePhoto()).rows.length, 0);
    });

  } finally { await db.close(); }
});
