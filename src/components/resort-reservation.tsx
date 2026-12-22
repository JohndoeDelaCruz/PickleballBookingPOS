"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reserveResort } from "@/app/resort/actions";
import { createClient } from "@/lib/supabase/client";
import { addDays, localDate, money } from "@/lib/booking";
import { resortPackageTime, resortQuote, type ResortPackage } from "@/lib/resort";
import styles from "./resort.module.css";

export function ResortReservation({ packages, enabled, signedIn, userName, initial, staff = false }: {
  packages: ResortPackage[]; enabled: boolean; signedIn: boolean; userName: string; staff?: boolean;
  initial: { package?: string; date?: string; guests?: string; hours?: string; gas?: string };
}) {
  const today = localDate();
  const router = useRouter();
  const [id, setId] = useState(packages.some(p => p.id === initial.package) ? initial.package! : packages[0]?.id);
  const p = packages.find(p => p.id === id);
  const [date, setDate] = useState(initial.date && /^\d{4}-\d{2}-\d{2}$/.test(initial.date) && initial.date >= today && initial.date <= addDays(today, 30) ? initial.date : addDays(today, 1));
  const [guests, setGuests] = useState(Math.max(1, Math.min(p?.max_guests ?? 1, Number(initial.guests) || p?.included_guests || 1)));
  const [hours, setHours] = useState(Math.max(0, Math.min(p?.max_extra_hours ?? 0, Number(initial.hours) || 0)));
  const [gas, setGas] = useState(initial.gas === "1");
  const [full, setFull] = useState(false);
  const [method, setMethod] = useState<"cash" | "gcash">("cash");
  const [availability, setAvailability] = useState<{ package_id: string; available: boolean }[] | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    let active = true;
    setAvailability(null);
    if (!enabled || !date) return;
    const client = createClient();
    const refresh = async () => {
      const { data, error } = await client.rpc("get_resort_availability", { p_date: date, p_extra_hours: hours });
      if (active) setAvailability(error ? [] : data ?? []);
    };
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [date, hours, enabled]);

  if (!p) return <div className={styles.card}>Resort packages will be available soon.</div>;
  const quote = resortQuote(p, guests, hours, gas);
  const available = availability?.find(row => row.package_id === p.id)?.available;
  return <form className={styles.layout} onSubmit={event => {
    event.preventDefault();
    if (!enabled || available !== true || pending) return;
    if (!signedIn) {
      const query = new URLSearchParams({ package: p.id, date, guests: String(guests), hours: String(hours), gas: gas ? "1" : "0" });
      router.push(`/login?next=${encodeURIComponent(`/resort?${query}`)}`); return;
    }
    const data = new FormData(event.currentTarget);
    setError("");
    start(async () => {
      const result = await reserveResort({ package_id: p.id, date, guests, extra_hours: hours, gas_stove: gas,
        name: data.get("name"), phone: data.get("phone"), full_payment: full, expected_total_cents: quote.total,
        staff_method: staff ? method : undefined, reference: staff ? String(data.get("reference") ?? "") : undefined });
      if (result.id) router.push(`/resort/reservations/${result.id}`);
      else setError(result.error ?? "Could not reserve the resort.");
    });
  }}>
    <div className={styles.stack}>
      <section className={`${styles.card} ${styles.stack}`}><h2>Choose your package</h2>
        {packages.map(item => <button key={item.id} className={styles.package} type="button" aria-pressed={p.id === item.id} onClick={() => {
          setId(item.id); setGuests(Math.min(item.max_guests, Math.max(1, guests))); setHours(Math.min(hours, item.max_extra_hours)); setGas(false); setError("");
        }}>
          <strong>{item.name}</strong><b>{money(item.price_cents / 100)}</b>
          <small>{resortPackageTime(item)} · {item.included_guests} guests included</small>
          {item.max_guests > item.included_guests && <small>{money(item.extra_guest_cents / 100)} per additional guest · Up to {item.max_guests} guests total</small>}
          <small>{item.description}</small>
        </button>)}
      </section>
      <section className={`${styles.card} ${styles.stack}`}><h2>Your stay</h2>
        <div className={styles.fields}>
          <label className={styles.field}>Date<input type="date" min={today} max={addDays(today, 30)} required value={date} onChange={e => setDate(e.target.value)} /></label>
          <label className={styles.field}>Total guests (max {p.max_guests})<input type="number" min={1} max={p.max_guests} required value={guests} onChange={e => setGuests(Number(e.target.value))} /></label>
          <label className={styles.field}>Extra hours · {money(p.extra_hour_cents / 100)}/hour<input type="number" min={0} max={p.max_extra_hours} value={hours} onChange={e => setHours(Number(e.target.value))} /></label>
          {p.gas_stove_cents > 0 && <label className="checkbox-label"><input type="checkbox" checked={gas} onChange={e => setGas(e.target.checked)} /> Gas stove · {money(p.gas_stove_cents / 100)}</label>}
        </div>
        <p className={styles.availability} aria-live="polite">{!enabled ? "Online resort reservations will open soon." : availability === null ? "Checking availability…" : available ? "Available for your group." : "Unavailable for the selected date and package."}</p>
        {signedIn && <div className={styles.fields}>
          <label className={styles.field}>Full name<input name="name" autoComplete="name" required defaultValue={userName} minLength={2} maxLength={100} /></label>
          <label className={styles.field}>Mobile number<input name="phone" autoComplete="tel" type="tel" placeholder="09171234567" required /></label>
        </div>}
      </section>
    </div>
    <section className={`${styles.card} ${styles.stack}`}><h2>Reservation summary</h2>
      <p>{p.name} · {date} · {resortPackageTime(p, hours)}</p>
      <dl className={styles.rows}>
        <div><dt>Package ({p.included_guests} included)</dt><dd>{money(p.price_cents / 100)}</dd></div>
        <div><dt>Additional guests{quote.additionalGuests > 0 ? ` (${quote.additionalGuests} × ${money(p.extra_guest_cents / 100)})` : ""}</dt><dd>{money(quote.guestCents / 100)}</dd></div>
        <div><dt>Extra hours</dt><dd>{money(quote.hourCents / 100)}</dd></div>
        <div><dt>Gas stove rental</dt><dd>{money(quote.gasCents / 100)}</dd></div>
      </dl>
      <div className={styles.total}>Total <b>{money(quote.total / 100)}</b></div>
      <div role="group" aria-label="Payment option" className={styles.stack}>
        <label className="checkbox-label"><input type="radio" checked={!full} onChange={() => setFull(false)} /> Reservation fee · {p.deposit_percent}%</label>
        <label className="checkbox-label"><input type="radio" checked={full} onChange={() => setFull(true)} /> Full payment</label>
      </div>
      <dl className={styles.rows}><div><dt>{staff ? "Collect now" : "Pay now via GCash"}</dt><dd>{money((full ? quote.total : quote.deposit) / 100)}</dd></div><div><dt>Balance</dt><dd>{money((full ? 0 : quote.total - quote.deposit) / 100)}</dd></div></dl>
      {staff && <><label className={styles.field}>Payment method<select value={method} onChange={e => setMethod(e.target.value as "cash" | "gcash")}><option value="cash">Cash</option><option value="gcash">GCash</option></select></label>{method === "gcash" && <label className={styles.field}>Verified GCash reference<input name="reference" required minLength={6} maxLength={40} /></label>}</>}
      <small>Pickleball court time and paddle rental are booked and paid for separately by confirmed resort guests.</small>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button className="button button-lime" disabled={!enabled || available !== true || pending || guests < 1 || guests > p.max_guests || hours < 0 || hours > p.max_extra_hours}>{pending ? "Reserving…" : staff ? "Record payment and confirm" : signedIn ? "Reserve the resort" : "Log in to reserve"}</button>
    </section>
  </form>;
}
