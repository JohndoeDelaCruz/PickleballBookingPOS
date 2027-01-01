"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, CalendarDays, Check, Clock3, Info, Minus, Plus, Users } from "lucide-react";
import { reserveResort } from "@/app/resort/actions";
import { createClient } from "@/lib/supabase/client";
import { addDays, formatDate, formatHour, isValidDate, localDate, money } from "@/lib/booking";
import { BookingDatePicker } from "./booking-date-picker";
import { resortPackageTime, resortQuote, type ResortPackage } from "@/lib/resort";
import { packagePhotos, PackageGallery, PackageSummary, PhotoButton } from "./package-gallery";
import { isStoredResortPhoto, resortPhotoUrl } from "@/lib/resort-gallery";
import styles from "./resort.module.css";
import booking from "./resort-booking.module.css";

export type ResortBookingSelection = {
  package?: string;
  date?: string;
  guests?: string;
  hours?: string;
  gas?: string;
  full?: string;
};

type AvailablePackage = { package_id: string; available: boolean };

function StayTimes({ date, start, end, guests }: { date: string; start: number; end: number; guests: number | null }) {
  const day = (hour: number) => formatDate(addDays(date, Math.floor(hour / 24)), {
    month: "short", day: "numeric", year: "numeric",
  });
  return (
    <dl className={`${styles.rows} ${booking.stayTimes}`}>
      <div><dt><CalendarDays size={16} aria-hidden="true" /> Check-in</dt><dd>{day(start)} · {formatHour(start)}</dd></div>
      <div><dt><Clock3 size={16} aria-hidden="true" /> Check-out</dt><dd>{day(end)} · {formatHour(end % 24)}</dd></div>
      <div><dt><Users size={16} aria-hidden="true" /> Guests</dt><dd>{guests ?? "—"}</dd></div>
    </dl>
  );
}

function QuantityField({ label, min, max, value, onChange, stepper }: {
  label: string; min: number; max: number; value: number | null; onChange: (value: number | null) => void; stepper: boolean;
}) {
  const id = useId();
  const current = value ?? min;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={stepper ? booking.stepper : undefined}>
        {stepper && <button type="button" aria-label={`Decrease ${label}`} disabled={current <= min}
          onClick={() => onChange(Math.min(max, Math.max(min, Math.floor(current) - 1)))}>
          <Minus size={16} aria-hidden="true" />
        </button>}
        <input id={id} type="number" min={min} max={max} inputMode="numeric" required={min > 0}
          value={value ?? ""} onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)} />
        {stepper && <button type="button" aria-label={`Increase ${label}`} disabled={current >= max}
          onClick={() => onChange(Math.max(min, Math.min(max, Math.floor(current) + 1)))}>
          <Plus size={16} aria-hidden="true" />
        </button>}
      </div>
    </div>
  );
}

export function ResortReservation({ packages, enabled, signedIn, userName, initial, staff = false }: {
  packages: ResortPackage[]; enabled: boolean; signedIn: boolean; userName: string; staff?: boolean;
  initial: ResortBookingSelection;
}) {
  const [today] = useState(localDate);
  const lastDate = addDays(today, 30);
  const router = useRouter();
  const [id, setId] = useState(initial.package);
  const [preview, setPreview] = useState<{ id: string; start: number } | null>(null);
  const previewPackage = preview && packages.find(item => item.id === preview.id);
  const p = packages.find((item) => item.id === id) ?? packages[0];
  const [date, setDate] = useState(
    isValidDate(initial.date) && initial.date >= today && initial.date <= lastDate ? initial.date : addDays(today, 1),
  );
  const [guests, setGuests] = useState<number | null>(
    Math.max(1, Math.min(p?.max_guests ?? 1, Math.trunc(Number(initial.guests)) || p?.included_guests || 1)),
  );
  const [hours, setHours] = useState<number | null>(
    Math.max(0, Math.min(p?.max_extra_hours ?? 0, Math.trunc(Number(initial.hours)) || 0)),
  );
  const [gas, setGas] = useState(initial.gas === "1");
  const [full, setFull] = useState(initial.full === "1");
  const [method, setMethod] = useState<"cash" | "gcash">("cash");
  const [availability, setAvailability] = useState<{ date: string; hours: number; rows: AvailablePackage[] | null } | null>(null);
  const [refreshCount, refreshAvailability] = useState(0);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const summaryRef = useRef<HTMLElement>(null);
  const [showShortcut, setShowShortcut] = useState(false);
  const extraHours = hours ?? 0;
  const validDate = isValidDate(date) && date >= today && date <= lastDate;
  const validHours = Number.isInteger(extraHours) && extraHours >= 0 && extraHours <= (p?.max_extra_hours ?? 0);

  useEffect(() => {
    if (staff || !summaryRef.current) return;
    const observer = new IntersectionObserver(([entry]) => setShowShortcut(!entry.isIntersecting && entry.boundingClientRect.top > 0), {
      rootMargin: "0px 0px -150px",
    });
    observer.observe(summaryRef.current);
    return () => observer.disconnect();
  }, [staff, packages.length]);

  useEffect(() => {
    if (!enabled || !validDate || !validHours) return;
    let active = true;
    const client = createClient();
    async function refresh() {
      let rows: AvailablePackage[] | null = null;
      try {
        const { data, error } = await client.rpc("get_resort_availability", { p_date: date, p_extra_hours: extraHours });
        if (!error) rows = data ?? [];
      } catch {
        // Leave the reservation disabled until availability can be checked.
      }
      if (active) setAvailability({ date, hours: extraHours, rows });
    }
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [date, extraHours, enabled, validDate, validHours, refreshCount]);

  if (!p) return <div className={staff ? styles.card : booking.unavailable}>Resort packages will be available soon.</div>;
  const guestCount = guests ?? 0;
  const validGuests = Number.isInteger(guestCount) && guestCount >= 1 && guestCount <= p.max_guests;
  const gasSelected = gas && p.gas_stove_cents > 0;
  const quote = resortQuote(p, validGuests ? guestCount : p.included_guests, validHours ? extraHours : 0, gasSelected);
  const currentAvailability = availability?.date === date && availability.hours === extraHours ? availability : null;
  const available = currentAvailability?.rows?.find((row) => row.package_id === p.id)?.available;
  const canReserve = enabled && available === true && validDate && validGuests && validHours;
  const due = full ? quote.total : quote.deposit;
  function selectPackage(item: ResortPackage) {
    if (p?.id === item.id) return;
    setId(item.id);
    setGuests(Math.min(item.max_guests, Math.max(1, guestCount)));
    setHours(Math.min(Math.max(0, extraHours), item.max_extra_hours));
    setGas(false);
    setError("");
  }

  function changeDate(next: string) {
    if (next === date || (!staff && (!isValidDate(next) || next < today || next > lastDate))) return;
    setDate(next);
    setAvailability(null);
    setError("");
  }

  return (
    <form className={staff ? styles.layout : `${styles.layout} ${booking.form}`} onSubmit={(event) => {
      event.preventDefault();
      if (!canReserve || pending) return;
      if (!signedIn) {
        const query = new URLSearchParams({
          package: p.id, date, guests: String(guestCount), hours: String(extraHours), gas: gasSelected ? "1" : "0", full: full ? "1" : "0",
        });
        router.push(`/login?next=${encodeURIComponent(`/resort?${query}`)}`);
        return;
      }
      const data = new FormData(event.currentTarget);
      setError("");
      start(async () => {
        const result = await reserveResort({
          package_id: p.id, package_revision: p.included_areas ? p.revision : undefined, date, guests: guestCount, extra_hours: extraHours, gas_stove: gasSelected,
          name: data.get("name"), phone: data.get("phone"), full_payment: full, expected_total_cents: quote.total,
          staff_method: staff ? method : undefined, reference: staff ? String(data.get("reference") ?? "") : undefined,
        });
        if (result.id) router.push(`/resort/reservations/${result.id}`);
        else setError(result.error ?? "Could not reserve the resort.");
      });
    }}>
      <div className={staff ? styles.stack : booking.details}>
        {!staff && <BookingDatePicker today={today} date={date} onChange={changeDate} />}
        <section className={`${styles.card} ${styles.stack} ${booking.section}`} aria-label="Resort packages">
          <div className={booking.sectionHeading}>
            <h2>Choose your package</h2>
            {!staff && <span className={booking.zone}>Philippine time</span>}
          </div>
          <div className={booking.packageGrid} role="group" aria-label="Choose your package">
            {packages.map((item, index) => {
              const selected = p.id === item.id;
              const showUnavailable = enabled && validHours && extraHours <= item.max_extra_hours &&
                currentAvailability?.rows?.some((row) => row.package_id === item.id && !row.available);
              const cover = packagePhotos(item)[0]?.path ?? "/images/casa-poolside.webp";
              return (
                <div key={item.id} className={booking.choice}>
                  <button className={`${styles.package} ${booking.package}`} type="button"
                    aria-pressed={selected} onClick={() => selectPackage(item)}>
                    {!staff && <span className={booking.packagePhoto}>
                      <Image src={resortPhotoUrl(cover)} alt="" fill unoptimized={isStoredResortPhoto(cover)}
                        loading={index < 2 ? "eager" : "lazy"} sizes={packages.length === 1 ? "680px" : "360px"} />
                    </span>}
                    <span className={booking.packageCopy}>
                      <strong>{item.name}</strong>
                      <b>{money(item.price_cents / 100)}</b>
                      <small>{!staff && <Clock3 size={15} aria-hidden="true" />}{resortPackageTime(item)}</small>
                      <small>{!staff && <Users size={15} aria-hidden="true" />}{item.included_guests} {item.included_guests === 1 ? "guest" : "guests"} included</small>
                      {!staff && showUnavailable && <small className={booking.notAvailable}>Unavailable</small>}
                      {staff && item.description && <small>{item.description}</small>}
                    </span>
                    {!staff && <span className={booking.packageMark} aria-hidden="true">{selected && <Check size={14} />}</span>}
                  </button>
                  {!staff && <PhotoButton pkg={item} onOpen={() => setPreview({ id: item.id, start: 0 })} />}
                </div>
              );
            })}
          </div>
          {!staff && p.description && <p className={booking.packageDescription}>{p.description}</p>}
        </section>
        <section className={`${styles.card} ${styles.stack} ${booking.section}`} aria-label="Stay details">
          <div className={booking.sectionHeading}>
            <h2>Your stay</h2>
            {enabled && validDate && validHours && available && <span className={booking.available}><Check size={15} aria-hidden="true" /> Available</span>}
          </div>
          <div className={staff ? styles.fields : booking.quantities}>
            {staff && <label className={styles.field}>Date
              <input type="date" min={today} max={lastDate} required value={date} onChange={(event) => changeDate(event.target.value)} />
            </label>}
            <QuantityField label={`Guests (max ${p.max_guests})`} min={1} max={p.max_guests} value={guests} onChange={setGuests} stepper={!staff} />
          </div>
          {p.max_guests > p.included_guests && <p className={booking.guestNote}>
            {p.included_guests} guests included · {money(p.extra_guest_cents / 100)} per additional guest
          </p>}
          {(p.max_extra_hours > 0 || p.gas_stove_cents > 0) && (
            <div className={booking.addOns}>
              {p.max_extra_hours > 0 && <QuantityField label={`Extra hours · ${money(p.extra_hour_cents / 100)}/hour`}
                min={0} max={p.max_extra_hours} value={hours} stepper={!staff} onChange={(value) => {
                  if ((value ?? 0) !== extraHours) setAvailability(null);
                  setHours(value);
                  setError("");
                }} />}
              {p.gas_stove_cents > 0 && <label className={`checkbox-label ${booking.gas}`}>
                <input type="checkbox" checked={gas} onChange={(event) => setGas(event.target.checked)} />
                Gas stove rental · {money(p.gas_stove_cents / 100)}
              </label>}
            </div>
          )}
          <div className={booking.availability} role="status">
            {!enabled ? "Online resort reservations will open soon."
              : !validDate || !validHours ? "Enter a valid date and number of extra hours."
              : !currentAvailability ? "Checking availability…"
              : !currentAvailability.rows ? <>
                Couldn’t check availability.{" "}
                <button type="button" onClick={() => { setAvailability(null); refreshAvailability((count) => count + 1); }}>Try again</button>
              </> : !available ? "This package is unavailable on the selected date."
              : !validGuests ? `Enter a guest count between 1 and ${p.max_guests}.`
              : <span className="sr-only">Available on this date.</span>}
          </div>
        </section>
        {signedIn && <section className={`${styles.card} ${styles.stack} ${booking.section}`} aria-label="Contact details">
          <h2>Contact details</h2>
          <div className={staff ? styles.fields : booking.contacts}>
            <label className={styles.field}>Full name<input name="name" autoComplete="name" required defaultValue={userName} minLength={2} maxLength={100} /></label>
            <label className={styles.field}>Mobile number<input name="phone" autoComplete="tel" type="tel" placeholder="09171234567" required /></label>
          </div>
        </section>}
      </div>
      <section className={`${styles.card} ${styles.stack} ${staff ? "" : booking.summary}`} aria-label="Booking summary"
        ref={summaryRef} tabIndex={staff ? undefined : -1}>
        {staff ? <h2>Booking summary</h2> : <div className={booking.summaryHeading}>
          <h2>Booking summary</h2>
          <span>{p.name}</span>
        </div>}
        {staff ? <div className={booking.summaryMeta}>
          <span><CalendarDays size={16} aria-hidden="true" /> {validDate ? formatDate(date, { month: "short", day: "numeric", year: "numeric" }) : "Choose a date"}</span>
          {validGuests && <span><Users size={16} aria-hidden="true" /> {guestCount} {guestCount === 1 ? "guest" : "guests"}</span>}
        </div> : <StayTimes date={date} start={p.start_hour} end={p.start_hour + p.duration + (validHours ? extraHours : 0)}
          guests={validGuests ? guestCount : null} />}
        {!staff && <PackageSummary pkg={p} onOpen={start => setPreview({ id: p.id, start })} />}
        <dl className={`${styles.rows} ${booking.priceList}`}>
          <div><dt>{p.name}{staff && <small><Clock3 size={13} aria-hidden="true" /> {resortPackageTime(p, validHours ? extraHours : 0)}</small>}</dt><dd>{money(p.price_cents / 100)}</dd></div>
          {quote.additionalGuests > 0 && <div><dt>{quote.additionalGuests} additional {quote.additionalGuests === 1 ? "guest" : "guests"}</dt><dd>{money(quote.guestCents / 100)}</dd></div>}
          {extraHours > 0 && validHours && <div><dt>Extra hours</dt><dd>{money(quote.hourCents / 100)}</dd></div>}
          {gasSelected && <div><dt>Gas stove rental</dt><dd>{money(quote.gasCents / 100)}</dd></div>}
        </dl>
        <div className={`${styles.total} ${staff ? "" : booking.stayTotal}`} aria-live="polite">Total <b>{money(quote.total / 100)}</b></div>
        <fieldset className={booking.payment}>
          <legend>Payment options</legend>
          <label className="checkbox-label"><input type="radio" name="payment-option" checked={!full} onChange={() => setFull(false)} /> {p.deposit_percent}% reservation fee
            {!staff && <b>{money(quote.deposit / 100)}</b>}
          </label>
          <label className="checkbox-label"><input type="radio" name="payment-option" checked={full} onChange={() => setFull(true)} /> Full payment
            {!staff && <b>{money(quote.total / 100)}</b>}
          </label>
        </fieldset>
        <dl className={`${styles.rows} ${booking.due}`}>
          <div><dt>{staff ? "Collect now" : "Pay now via GCash"}</dt><dd>{money(due / 100)}</dd></div>
          <div><dt>Remaining balance</dt><dd>{money((quote.total - due) / 100)}</dd></div>
        </dl>
        {staff && <>
          <label className={styles.field}>Payment method
            <select value={method} onChange={(event) => setMethod(event.target.value as "cash" | "gcash")}>
              <option value="cash">Cash</option><option value="gcash">GCash</option>
            </select>
          </label>
          {method === "gcash" && <label className={styles.field}>Verified GCash reference<input name="reference" required minLength={6} maxLength={40} /></label>}
        </>}
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {!staff && !canReserve && <p className={booking.summaryNotice}>
          {!enabled ? "Online reservations are closed."
            : !validGuests || !validHours ? "Check the guest count and extra hours above."
            : !currentAvailability ? "Checking availability…"
            : !currentAvailability.rows ? "Retry the availability check before reserving."
            : "Choose another date or package to reserve."}
        </p>}
        <button type="submit" className={`button button-lime ${booking.submit}`} disabled={!canReserve || pending}>
          {pending ? "Reserving…" : staff ? "Record payment and confirm" : signedIn ? "Reserve the resort" : "Log in to reserve"}
          {!staff && <ArrowRight size={18} aria-hidden="true" />}
        </button>
        <p className={booking.courtNote}><Info size={17} aria-hidden="true" /> Pickleball court time and paddle rentals are booked separately by confirmed resort guests.</p>
      </section>
      {!staff && showShortcut && <div className={booking.shortcut}>
        <div><span>Stay total</span><strong>{money(quote.total / 100)}</strong></div>
        <button type="button" onClick={() => {
          summaryRef.current?.focus({ preventScroll: true });
          summaryRef.current?.scrollIntoView({ block: "start" });
        }}>
          View summary <ArrowDown size={16} aria-hidden="true" />
        </button>
      </div>}
      {preview && previewPackage && <PackageGallery pkg={previewPackage} start={preview.start}
        onClose={() => setPreview(null)}
        action={{
          price: previewPackage.price_cents / 100, selected: previewPackage.id === p.id, disabled: pending,
          onSelect: () => { selectPackage(previewPackage); setPreview(null); },
        }} />}
    </form>
  );
}
