"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, CircleDot, Clock3, Timer, Users } from "lucide-react";
import type { VenueSettings } from "@/lib/types";
import { BookingSteps } from "./booking-steps";
import styles from "./booking-calendar.module.css";

export type BookingBarDetails = {
  total: string;
  selection: string;
  discount?: string;
  disabled: boolean;
  rows: { label: keyof typeof summaryIcons; value: string }[];
};

const summaryIcons = {
  Court: CircleDot,
  Date: CalendarDays,
  Time: Clock3,
  Duration: Timer,
  Players: Users,
};

export function BookingSummary({ details, openPlay, date, closed, onContinue }: {
  details: BookingBarDetails | null;
  openPlay: boolean;
  date: string;
  closed: boolean;
  onContinue: () => void;
}) {
  return (
    <aside className={styles.bookingSummary} aria-label="Booking summary">
      <div className={styles.summaryHeading}>
        <h2>Booking summary</h2>
        <span>{openPlay ? "Open play" : "Private court"}</span>
      </div>
      {details ? (
        <>
          <dl className={styles.summaryRows}>
            {details.rows.map(({ label, value }) => {
              const Icon = summaryIcons[label];
              return <div key={label}><dt><Icon size={18} aria-hidden="true" /> {label}</dt><dd>{value}</dd></div>;
            })}
            {details.discount && <div><dt>Membership discount</dt><dd>−{details.discount}</dd></div>}
          </dl>
          <p className={styles.summaryTotal} aria-live="polite"><span>Total</span><strong>{details.total}</strong></p>
          <button type="button" className={`button button-lime ${styles.reviewAction}`} disabled={details.disabled} onClick={onContinue}>
            Continue <ArrowRight size={17} aria-hidden="true" />
          </button>
        </>
      ) : (
        <div className={styles.emptySummary}>
          <strong><CalendarDays size={17} aria-hidden="true" /> {date}</strong>
          <p>{closed ? "Choose another date to continue." : openPlay
            ? "Choose your group size and select a session to see your total."
            : "Choose a start time to see your booking total."}</p>
        </div>
      )}
    </aside>
  );
}

export function BookingBar({ details, onContinue }: {
  details: BookingBarDetails | null;
  onContinue: () => void;
}) {
  const [lastDetails, setLastDetails] = useState(details);
  if (details && details !== lastDetails) setLastDetails(details);
  const display = details ?? lastDetails;

  return <div className={styles.bookingBarDock}>
    <div className={styles.bookingBar} data-booking-bar data-visible={Boolean(details)}
      inert={!details} aria-hidden={!details}>
      <div aria-live="polite">
        <strong>{display?.total}</strong>
        <small>{display?.selection}</small>
        <small>{display?.rows.find(({ label }) => label === "Time")?.value}</small>
      </div>
      <button type="button" className={`button button-lime ${styles.reviewAction}`} disabled={!details || details.disabled} onClick={onContinue}>
        Continue <ArrowRight size={16} aria-hidden="true" />
      </button>
    </div>
  </div>;
}

export function BookingReviewHeading({ final, onBack, disabled }: {
  final: boolean;
  onBack: (target: "selection" | "details") => void;
  disabled: boolean;
}) {
  return <div className={styles.reviewHeading}>
    <h1 className={styles.reviewTitle} data-booking-review-heading tabIndex={-1}>
      {final ? "Review booking" : "Booking details"}
    </h1>
    <BookingSteps step={final ? "review" : "details"} onBack={onBack} disabled={disabled} />
  </div>;
}

export function ContactFields({ name, phone, setName, setPhone }: {
  name: string; phone: string; setName: (value: string) => void; setPhone: (value: string) => void;
}) {
  return <>
    <h2>Contact details</h2>
    <div className="field-grid">
      <label className="field">
        <span>Full name</span>
        <input autoComplete="name" name="name" value={name} onChange={event => setName(event.target.value)}
          required minLength={2} maxLength={100} />
      </label>
      <label className="field">
        <span>Mobile number</span>
        <input type="tel" name="phone" autoComplete="tel" placeholder="09171234567" value={phone}
          pattern="(?:\+63|0)9[0-9]{9}" title="Use a Philippine mobile number, e.g. 09171234567."
          onChange={event => setPhone(event.target.value.trim())} required />
      </label>
    </div>
  </>;
}

export function ContactSummary({ name, phone }: { name: string; phone: string }) {
  return <dl className="summary-rows">
    <div><dt>Full name</dt><dd>{name}</dd></div>
    <div><dt>Mobile number</dt><dd>{phone}</dd></div>
  </dl>;
}

export function BookingPolicy({ venue, id }: { venue: VenueSettings; id: string }) {
  return <details className={styles.policy} id={id}>
    <summary>Booking &amp; cancellation policy</summary>
    <p className="small-print">{venue.cancellation_policy}</p>
    <Link href="/court-rules" target="_blank" rel="noopener noreferrer" className="text-link policy-link">
      Read the full court rules
    </Link>
    <p className="small-print">
      Unpaid holds expire after {venue.hold_minutes} minutes. Submitted payments stay pending for staff verification.
      Contact the venue if you paid after your hold expired.
    </p>
  </details>;
}
