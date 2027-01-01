"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { cancelResort, reserveGuestCourt, resortPayment } from "@/app/resort/actions";
import { createClient } from "@/lib/supabase/client";
import { addDays, formatDate, formatHour, localDate, money } from "@/lib/booking";
import type { Availability, VenueSettings } from "@/lib/types";
import type { Court } from "@/lib/courts";
import { resortGuestCourtTotal, resortStatusLabels, resortStayDates, resortStayTime, type ResortBooking, type ResortSettings } from "@/lib/resort";
import styles from "./resort.module.css";
import guest from "./guest-court.module.css";
import { PackageInclusions } from "./resort-photos";

export function ResortBookingDetail({ booking, venue, settings, courts, linked, owner, staff }: {
  booking: ResortBooking; venue: VenueSettings; settings: ResortSettings | null; courts: Court[];
  linked: { id: string; booking_date: string; start_hour: number; duration: number; status: string; total_amount: number }[];
  owner: boolean; staff: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return <div className={styles.layout}>
    <div className={styles.stack}>
      <section className={`${styles.card} ${styles.stack}`}>
        <div className={styles.row}><h2>{booking.package_name}</h2><span className={styles.status} data-status={booking.status}>{resortStatusLabels[booking.status]}</span></div>
        <p>{resortStayTime(booking)} · {booking.guest_count} guests</p>
        <small>{booking.reference} · {venue.name}</small>
        <PackageInclusions areas={booking.included_areas} description={booking.package_description} />
        <dl className={styles.rows}>
          <div><dt>Package</dt><dd>{money(booking.package_cents / 100)}</dd></div>
          <div><dt>Additional guests</dt><dd>{money(booking.extra_guest_total_cents / 100)}</dd></div>
          <div><dt>Additional hours</dt><dd>{money(booking.extra_hour_total_cents / 100)}</dd></div>
          <div><dt>Gas stove</dt><dd>{money(booking.gas_stove_total_cents / 100)}</dd></div>
        </dl>
        <div className={styles.total}>Total <b>{money(booking.total_cents / 100)}</b></div>
        <dl className={styles.rows}><div><dt>Payment received</dt><dd>{money(booking.paid_cents / 100)}</dd></div><div><dt>Outstanding balance</dt><dd>{money((booking.total_cents - booking.paid_cents) / 100)}</dd></div></dl>
      </section>
      {booking.status === "confirmed" && settings && (owner || staff) && <GuestCourtForm booking={booking} settings={settings} venue={venue} courts={courts} staff={staff && !owner} />}
      {linked.length > 0 && <section className={styles.card}><h2>Associated court bookings</h2><div className={styles.list}>{linked.map(b => <Link className={styles.booking} href={staff && !owner ? `/admin/court-reservations/${b.id}` : `/booking/${b.id}`} key={b.id}>
        <strong>{formatDate(b.booking_date)} · {formatHour(b.start_hour)}–{formatHour(b.start_hour + b.duration)}</strong><span>{money(b.total_amount)} · {b.status.replaceAll("_", " ")}</span>
      </Link>)}</div></section>}
    </div>
    <section className={`${styles.card} ${styles.stack}`}>
      <h2>Payment</h2>
      {booking.status === "awaiting_payment" ? <>
        <strong>Pay {money(booking.initial_payment_cents / 100)} via GCash</strong>
        {venue.gcash_qr_url && <img className={styles.qr} src={venue.gcash_qr_url} alt="Venue GCash payment QR" />}
        <p>{venue.gcash_name}<br />{venue.gcash_number}</p>
        {booking.hold_expires_at && <small>Submit your payment reference before {new Date(booking.hold_expires_at).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} (Philippine time).</small>}
        {owner && <form className={styles.stack} onSubmit={event => {
          event.preventDefault(); const data = new FormData(event.currentTarget); setError("");
          start(async () => { const result = await resortPayment(booking.id, String(data.get("reference"))); if (result.error) setError(result.error); else router.refresh(); });
        }}><label className={styles.field}>GCash reference<input name="reference" required minLength={6} maxLength={40} autoComplete="off" /></label><button className="button button-lime" disabled={pending}>Submit payment reference</button></form>}
        {owner && <button className="button button-outline" disabled={pending} onClick={() => { if (!window.confirm("Cancel this unpaid resort reservation?")) return; start(async () => { const result = await cancelResort(booking.id); if (result.error) setError(result.error); else router.refresh(); }); }}>Cancel unpaid booking</button>}
      </> : booking.status === "awaiting_verification" ? <p>Your payment reference has been submitted. The venue will verify it before confirming your stay.</p> : booking.status === "confirmed" ? <p>Your reservation is confirmed. Settle any balance with the venue before your stay.</p> : <p>{resortStatusLabels[booking.status]}. Contact the venue about any payments.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  </div>;
}

export function GuestCourtForm({ booking, settings, venue, courts, staff, customer = false }: { customer?: boolean; booking: ResortBooking; settings: ResortSettings; venue: VenueSettings; courts: Court[]; staff: boolean }) {
  const router = useRouter();
  const ui = customer ? guest : styles;
  const dates = resortStayDates(booking).filter(d => d >= localDate());
  const [date, setDate] = useState(dates[0] ?? "");
  const [court, setCourt] = useState(courts[0]?.id ?? 0);
  const [hour, setHour] = useState(settings.court_open_hour);
  const [duration, setDuration] = useState(1);
  const [quantity, setQuantity] = useState(0);
  const [method, setMethod] = useState<"cash" | "gcash">("cash");
  const [loadFailed, setLoadFailed] = useState(false);
  const [unavailable, setUnavailable] = useState<Availability[] | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    let active = true; setUnavailable(null);
    if (!date) return;
    const client = createClient();
    const refresh = async () => {
      const { data, error } = await client.rpc("get_resort_guest_court_availability", { p_booking: booking.id, p_date: date });
      if (active) {
        setLoadFailed(Boolean(error));
        setUnavailable(error ? [] : data ?? []);
      }
    };
    void refresh(); const timer = setInterval(refresh, 30000); return () => { active = false; clearInterval(timer); };
  }, [date, booking.id]);
  const startHours = Array.from({ length: settings.court_close_hour - settings.court_open_hour }, (_, i) => settings.court_open_hour + i).filter(h => {
    const start = `${date}T${String(h).padStart(2,"0")}:00:00`;
    const endTime = h + duration;
    const end = `${endTime === 24 ? addDays(date, 1) : date}T${String(endTime % 24).padStart(2,"0")}:00:00`;
    return !loadFailed && start >= booking.start_at && end <= booking.end_at && endTime <= settings.court_close_hour && new Date(`${start}+08:00`).getTime() > Date.now() && unavailable !== null && !unavailable.some(b => (b.court_id === null || b.court_id === court) && b.start_hour < h + duration && b.start_hour + b.duration > h);
  });
  const selected = startHours.includes(hour) ? hour : startHours[0];
  const unit = venue.equipment_rental_price * (venue.equipment_rental_hourly ? duration : 1);
  const total = selected === undefined ? 0 : resortGuestCourtTotal(settings, selected, duration, quantity, unit);
  return <section id={customer ? "guest-court" : undefined} className={`${ui.card} ${ui.stack}`}><h2>{customer ? "Guest court booking" : "Reserve pickleball during your stay"}</h2>
    <p>For resort guests only. Court time and equipment are charged separately.</p>
    {!dates.length || !courts.length ? <p>No future court times for this stay.</p> : <form className={ui.stack} onSubmit={event => {
      event.preventDefault(); if (selected === undefined) return; const form = new FormData(event.currentTarget); setError(""); start(async () => {
        const result = await reserveGuestCourt({ resort_booking_id: booking.id, court_id: court, date, start: selected, duration, quantity, expected_total_cents: total, staff_method: staff ? method : undefined, reference: staff ? String(form.get("reference") ?? "") : undefined });
        if (result.id) { if (staff) { router.refresh(); setUnavailable(null); const { data, error } = await createClient().rpc("get_resort_guest_court_availability", { p_booking: booking.id, p_date: date }); setUnavailable(error ? [{ court_id: null, start_hour: 0, duration: 24, status: "blocked" }] : data ?? []); } else router.push(`/booking/${result.id}`); } else setError(result.error ?? "Could not reserve the court.");
      });
    }}><div className={ui.fields}>
      <label className={ui.field}>Date<select value={date} onChange={e => { setUnavailable(null); setLoadFailed(false); setDate(e.target.value); }}>{dates.map(d => <option key={d} value={d}>{formatDate(d)}</option>)}</select></label>
      <label className={ui.field}>Court<select value={court} onChange={e => setCourt(Number(e.target.value))}>{courts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label className={ui.field}>{customer ? "Duration" : "Hours"}<select value={duration} onChange={e => setDuration(Number(e.target.value))}>{[1,2,3,4].map(d => <option key={d} value={d}>{customer ? `${d} ${d === 1 ? "hour" : "hours"}` : d}</option>)}</select></label>
      <label className={ui.field}>Start time<select disabled={selected === undefined} value={selected ?? ""} onChange={e => setHour(Number(e.target.value))}>{selected === undefined && <option value="">{unavailable === null ? "Checking…" : loadFailed ? "Unavailable" : "No times"}</option>}{startHours.map(h => <option key={h} value={h}>{formatHour(h)}</option>)}</select></label>
      <label className={ui.field}>Paddle sets<input type="number" min={0} max={venue.private_court_capacity} value={quantity} onChange={e => setQuantity(Number(e.target.value))} /></label>
    {staff && <><label className={ui.field}>Payment method<select value={method} onChange={e => setMethod(e.target.value as "cash" | "gcash")}><option value="cash">Cash</option><option value="gcash">GCash</option></select></label>{method === "gcash" && <label className={ui.field}>Verified reference<input name="reference" required /></label>}</>}
    </div>
    {loadFailed && <p role="alert" className={ui.error}>Court times couldn’t be loaded. Refresh to try again.</p>}
    {customer && !loadFailed && unavailable && selected === undefined && (
      <p role="status">No available times for this selection. Try a different date, court or duration.</p>
    )}
    <div className={ui.total} aria-live="polite">
      <span>Court total{customer && selected !== undefined && <small>{formatHour(selected)} – {formatHour(selected + duration)} PHT</small>}</span>
      <b>{selected === undefined ? "—" : money(total / 100)}</b>
    </div>
    {error && <p className={ui.error} role="alert">{error}</p>}<button className={customer ? guest.submit : "button button-lime"} disabled={selected === undefined || pending || quantity < 0 || quantity > venue.private_court_capacity}>{staff ? "Collect payment and reserve court" : "Reserve and pay for court"}</button></form>}
  </section>;
}
