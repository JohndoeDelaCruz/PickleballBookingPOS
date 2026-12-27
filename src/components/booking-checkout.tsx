"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CalendarDays, CircleDot, Clock3, Timer, Users } from "lucide-react";
import type { VenueSettings } from "@/lib/types";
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
            Review booking <ArrowRight size={17} aria-hidden="true" />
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
        Review booking <ArrowRight size={16} aria-hidden="true" />
      </button>
    </div>
  </div>;
}

export function BookingReviewHeading({ onBack, disabled }: { onBack: () => void; disabled?: boolean }) {
  return <div className={styles.reviewHeading}>
    <button type="button" className={styles.back} onClick={onBack} disabled={disabled}>
      <ArrowLeft size={16} aria-hidden="true" /> Back to availability
    </button>
    <h1 className={styles.reviewTitle} data-booking-review-heading tabIndex={-1}>Review <em>booking</em></h1>
  </div>;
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
