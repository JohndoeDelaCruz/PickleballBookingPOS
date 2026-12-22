"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { saveResortPackage, saveResortSettings, staffResortAction } from "@/app/resort/actions";
import { money } from "@/lib/booking";
import { resortPackageTime, resortStatusLabels, resortStayTime, type ResortBooking, type ResortPackage, type ResortSettings } from "@/lib/resort";
import { Modal } from "./modal";
import { useToast } from "./toast";
import { useAnimatedModal } from "./use-animated-modal";
import styles from "./resort.module.css";

const dayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const defaultPackage: Omit<ResortPackage, "id" | "revision"> = { name: "", description: "", active: true, weekdays: [1,2,3,4,5,6,7], start_hour: 7, duration: 10, price_cents: 1100000, included_guests: 25, max_guests: 25, extra_guest_cents: 10000, extra_hour_cents: 100000, max_extra_hours: 4, gas_stove_cents: 50000, deposit_percent: 50 };

function NumberField({ name, label, initial, min = 0, max, moneyField = false }: { name: string; label: string; initial: number; min?: number; max?: number; moneyField?: boolean }) {
  return <label className={styles.field}>{label}<input name={name} type="number" min={min} max={max} step={moneyField ? ".01" : 1} defaultValue={moneyField ? initial / 100 : initial} required /></label>;
}

function FormCard({ title, children, submit }: { title: string; children: ReactNode; submit: (form: FormData) => Promise<{ error?: string; success?: boolean }> }) {
  const router = useRouter();
  const [pending, start] = useTransition(), [message, setMessage] = useState(""), [error, setError] = useState(false);
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); setMessage("");
    start(async () => { const result = await submit(data); setError(Boolean(result.error)); setMessage(result.error ?? "Saved successfully."); if (!result.error) router.refresh(); });
  }
  return <form className={`${styles.card} ${styles.stack}`} aria-label={title} onSubmit={onSubmit}><fieldset disabled={pending} className={styles.fields}>{children}</fieldset>
    {message && <p role="status" className={error ? styles.error : undefined}>{message}</p>}
    <div><button className="button button-lime" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button></div>
  </form>;
}

export function ResortPackageEditor({ pkg }: { pkg?: ResortPackage }) {
  const p = pkg ?? defaultPackage;
  return <FormCard title={pkg ? pkg.name : "Add a package"} submit={async form => {
    const n = (key: string) => Number(form.get(key));
    const cents = (key: string) => Math.round(n(key) * 100);
    return saveResortPackage({ id: pkg?.id, revision: pkg?.revision, name: String(form.get("name")), description: String(form.get("description")), active: form.has("active"), weekdays: form.getAll("weekdays").map(Number), start_hour: n("start_hour"), duration: n("duration"), price_cents: cents("price"), included_guests: n("included_guests"), max_guests: n("max_guests"), extra_guest_cents: cents("extra_guest"), extra_hour_cents: cents("extra_hour"), max_extra_hours: n("max_extra_hours"), gas_stove_cents: cents("gas_stove"), deposit_percent: n("deposit_percent") });
  }}>
    <label className={styles.field}>Package name<input name="name" defaultValue={p.name} maxLength={80} required /></label>
    <label className="checkbox-label"><input type="checkbox" name="active" defaultChecked={p.active} /> Available to book</label>
    <label className={`${styles.field} ${styles.full}`}>Inclusions and description<textarea name="description" defaultValue={p.description} maxLength={1800} /></label>
    <NumberField name="price" label="Package price (₱)" initial={p.price_cents} min={1} moneyField />
    <NumberField name="deposit_percent" label="Reservation fee (%)" initial={p.deposit_percent} min={1} max={100} />
    <NumberField name="start_hour" label="Start hour (24-hour clock)" initial={p.start_hour} max={23} />
    <NumberField name="duration" label="Duration (hours)" initial={p.duration} min={1} max={24} />
    <span className={styles.full}>{resortPackageTime(p)}</span>
    <div className={styles.full}>
      <h3>Guest capacity and pricing</h3>
      <p className="small-print">Set the maximum above the included guest count to accept larger groups. Each additional guest is charged the rate below.</p>
    </div>
    <NumberField name="included_guests" label="Guests included in package price" initial={p.included_guests} min={1} max={500} />
    <NumberField name="max_guests" label="Maximum total guests" initial={p.max_guests} min={1} max={500} />
    <NumberField name="extra_guest" label="Rate per additional guest (₱)" initial={p.extra_guest_cents} moneyField />
    <div className={styles.full}>
      <h3>Extensions and add-ons</h3>
    </div>
    <NumberField name="extra_hour" label="Additional hour (₱)" initial={p.extra_hour_cents} moneyField />
    <NumberField name="max_extra_hours" label="Maximum additional hours" initial={p.max_extra_hours} max={12} />
    <NumberField name="gas_stove" label="Optional gas stove rental (₱)" initial={p.gas_stove_cents} moneyField />
    <div className={styles.full}><strong>Available days</strong><div className={styles.days}>{dayLabels.map((day, i) => <label key={day}><input type="checkbox" name="weekdays" value={i+1} defaultChecked={p.weekdays.includes(i+1)} />{day}</label>)}</div></div>
  </FormCard>;
}

export function ResortSettingsEditor({ settings }: { settings: ResortSettings }) {
  return <FormCard title="Resort booking & guest court rates" submit={form => saveResortSettings({ revision: settings.revision, booking_enabled: form.has("booking_enabled"), guest_court_day_rate: Number(form.get("day_rate")), guest_court_evening_rate: Number(form.get("evening_rate")), evening_start_hour: Number(form.get("evening_start_hour")), court_open_hour: Number(form.get("court_open_hour")), court_close_hour: Number(form.get("court_close_hour")) })}>
    <label className={`checkbox-label ${styles.full}`}><input type="checkbox" name="booking_enabled" defaultChecked={settings.booking_enabled} /> Enable resort bookings</label>
    <NumberField name="day_rate" label="Guest daytime court per hour (₱)" initial={Math.round(settings.guest_court_day_rate*100)} min={1} moneyField />
    <NumberField name="evening_rate" label="Guest evening court per hour (₱)" initial={Math.round(settings.guest_court_evening_rate*100)} min={1} moneyField />
    <NumberField name="evening_start_hour" label="Evening rate starts (hour)" initial={settings.evening_start_hour} max={23} />
    <NumberField name="court_open_hour" label="Guest court opens (hour)" initial={settings.court_open_hour} max={23} />
    <NumberField name="court_close_hour" label="Guest court closes (hour)" initial={settings.court_close_hour} min={1} max={24} />
    <p className={`${styles.full} small-print`}>Public court bookings and open play are closed on any date touched by a resort reservation. Confirmed resort guests can book private court time during their stay, subject to the guest court operating hours above.</p>
  </FormCard>;
}

const bookingActions = {
  verify: { title: "Check GCash payment", submit: "Confirm payment", destructive: false, feedback: "Payment confirmed." },
  reject: { title: "Reject GCash payment?", submit: "Reject payment", destructive: true, feedback: "Payment rejected and stay released." },
  cancel: { title: "Cancel this resort stay?", submit: "Cancel stay", destructive: true, feedback: "Stay cancelled." },
  no_show: { title: "Mark this guest as a no-show?", submit: "Mark no-show", destructive: true, feedback: "Marked as no-show." },
  balance: { title: "Record the balance payment", submit: "Record payment", destructive: false, feedback: "Balance payment recorded." },
} as const;

type ResortBookingAction = keyof typeof bookingActions;

export function ResortAdminBooking({ booking: r, manager }: { booking: ResortBooking; manager: boolean }) {
  const router = useRouter();
  const showToast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [method, setMethod] = useState("cash");
  const [confirmation, setConfirmation, closing] = useAnimatedModal<{ action: ResortBookingAction; reference: string }>();

  function confirm(action: ResortBookingAction, reference = "") {
    setError("");
    setConfirmation({ action, reference });
  }

  function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmation || pending) return;
    const { action, reference } = confirmation;
    setError("");
    start(async () => {
      try {
        const result = await staffResortAction(r.id, action, method, reference);
        if (result.error) {
          setError(result.error);
          return;
        }
        showToast(bookingActions[action].feedback);
        setConfirmation(null);
        router.refresh();
      } catch {
        setError("Couldn’t save this change. Refresh the stay before trying again.");
      }
    });
  }

  const action = confirmation?.action;
  const prompt = action && bookingActions[action];
  const paymentReference = action === "balance" ? confirmation?.reference : r.payment_reference;
  const checkPayment = action === "verify" || action === "balance" || action === "reject";
  return <article className={`${styles.booking} ${styles.adminBooking}`}>
    <header className={styles.adminBookingHeader}>
      <div>
        <h2>{r.customer_name}</h2>
        <p>{r.package_name} · {r.guest_count} {r.guest_count === 1 ? "guest" : "guests"} · {resortStayTime(r)}</p>
        <p className={styles.bookingReference}>{r.reference} · {r.customer_phone}</p>
      </div>
      <span data-status={r.status} className={styles.status}>{resortStatusLabels[r.status]}</span>
    </header>
    <dl className={styles.bookingAmounts}>
      <div><dt>Total</dt><dd>{money(r.total_cents / 100)}</dd></div>
      <div><dt>Paid</dt><dd>{money(r.paid_cents / 100)}</dd></div>
      <div><dt>Balance</dt><dd>{money((r.total_cents-r.paid_cents)/100)}</dd></div>
    </dl>
    {r.payment_reference && r.status === "awaiting_verification" && <p className={styles.paymentReview}>GCash reference {r.payment_reference} · {money(r.initial_payment_cents / 100)} to verify</p>}
    <div className={styles.bookingActions}>
      <Link href={`/resort/reservations/${r.id}`} className="button button-small button-outline">Details{r.status === "confirmed" ? " & guest court" : ""}</Link>
      {manager && r.status === "awaiting_verification" && <>
        <button type="button" className="button button-small button-lime" disabled={pending} onClick={() => confirm("verify")}>Check GCash payment</button>
        <button type="button" className="button button-small destructive" disabled={pending} onClick={() => confirm("reject")}>Reject payment</button>
      </>}
      {manager && ["awaiting_payment", "awaiting_verification", "confirmed"].includes(r.status) && <button type="button" className="button button-small destructive" disabled={pending} onClick={() => confirm("cancel")}>Cancel stay</button>}
      {manager && r.status === "confirmed" && new Date(`${r.start_at}+08:00`).getTime() <= Date.now() && <button type="button" className="button button-small destructive" disabled={pending} onClick={() => confirm("no_show")}>Mark no-show</button>}
    </div>
    {r.status === "confirmed" && r.paid_cents < r.total_cents && <details className={styles.collect}>
      <summary>Collect {money((r.total_cents - r.paid_cents) / 100)} balance</summary>
      <form className={`${styles.fields} ${styles.balanceForm}`} onSubmit={event => { event.preventDefault(); confirm("balance", String(new FormData(event.currentTarget).get("reference") ?? "").trim()); }}>
      <label className={styles.field}>Balance payment method<select value={method} onChange={e => setMethod(e.target.value)}><option value="cash">Cash</option><option value="gcash">GCash</option></select></label>
      {method === "gcash" && <label className={styles.field}>GCash reference<input name="reference" required minLength={6} maxLength={40} /></label>}
      <div className={styles.full}><button className="button button-small button-lime" disabled={pending}>Record balance payment</button></div>
      </form>
    </details>}
    {prompt && <Modal title={prompt.title} closing={closing} onClose={() => { if (!pending) setConfirmation(null); }}>
      <form className={styles.confirmation} onSubmit={submitAction}>
        <p><strong>{r.customer_name}</strong> · {r.reference}</p>
        {checkPayment ? <>
          <p>
            <strong>{money((action === "balance" ? r.total_cents - r.paid_cents : r.initial_payment_cents) / 100)}</strong>
            {paymentReference ? ` · GCash reference ${paymentReference}`
              : action === "balance" && method === "cash" ? " · Cash" : " · GCash reference unavailable"}
          </p>
          {action === "reject" && <p>Rejecting the payment releases this stay.</p>}
          <label className="checkbox-label">
            <input required type="checkbox" />
            {action === "reject" ? "I checked GCash and found no matching payment."
              : action === "balance" && method === "cash" ? "I received the cash payment."
                : "I matched the amount and reference in the venue’s GCash account."}
          </label>
        </> : <p>This releases the dates for new bookings. Any payments already recorded stay on the transaction.</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="submit" className={`button button-small ${prompt.destructive ? "destructive primary" : "button-lime"}`} disabled={pending}>
            {pending ? "Saving…" : prompt.submit}
          </button>
          <button type="button" className="button button-small button-outline" disabled={pending} onClick={() => setConfirmation(null)}>Go back</button>
        </div>
      </form>
    </Modal>}
  </article>;
}
