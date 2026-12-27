"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronRight, Clock3 } from "lucide-react";
import { DashboardRetry } from "@/components/dashboard-retry";
import { DashboardLink } from "@/components/dashboard-link";
import { addDays, formatDate, formatHour, localDate, money, TIME_ZONE } from "@/lib/booking";
import { courtName, type Court } from "@/lib/courts";
import { bookingPayments } from "@/lib/payment";
import { playerBookingActions, unpaidHoldDeadline, type BookingSummary } from "@/lib/player-bookings";
import { bookingStatusLabel } from "@/lib/types";
import styles from "./my-bookings.module.css";

const localHour = new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" });
const deadlineClock = new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });

export function BookingOverview({
  bookings, hold, now, courts, bookingsUnavailable, paymentUnavailable, showOpenPlay, children, playerHome,
}: {
  playerHome: boolean;
  bookings: BookingSummary[];
  hold: BookingSummary | null;
  now: number;
  courts: Court[] | undefined;
  bookingsUnavailable: boolean;
  paymentUnavailable: boolean;
  showOpenPlay: boolean;
  children: ReactNode;
}) {
  const [clock, setClock] = useState(now);
  const updatedTime = Math.max(now, clock);
  const { upcoming, payment, expired, next } = playerBookingActions(bookings, hold, updatedTime);
  const today = localDate(new Date(updatedTime));
  const hour = Number(localHour.format(updatedTime));
  const deadline = Math.min(...[...(hold ? [hold] : []), ...upcoming]
    .map(unpaidHoldDeadline).filter((time): time is number => time !== undefined && time > updatedTime));

  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const update = () => setClock(Date.now());
    const timeout = window.setTimeout(update, Math.max(1, deadline - Date.now() + 1));
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, [deadline, updatedTime]);

  const bookingTitle = (booking: BookingSummary) => booking.booking_type === "open_play" ? "Open play"
    : booking.court_id === null ? "Private court" : courtName(courts, booking.court_id);
  const bookingTime = (booking: BookingSummary) => `${formatHour(booking.start_hour)}–${formatHour(booking.start_hour + booking.duration)}`;
  const bookingDate = (booking: BookingSummary) => formatDate(booking.booking_date, { weekday: "short", month: "short", day: "numeric" });
  const expiry = payment?.hold_expires_at ? new Date(payment.hold_expires_at) : null;
  const expiryDay = expiry && localDate(expiry);
  const due = expiryDay === today ? "today" : expiryDay === addDays(today, 1) ? "tomorrow"
    : expiryDay ? formatDate(expiryDay, { month: "short", day: "numeric" }) : "";

  return (
    <>
      {payment && expiry ? (
        <section className={styles.paymentNotice} aria-labelledby="customer-payment-due">
          <span className={styles.iconTile}><Clock3 size={20} aria-hidden="true" /></span>
          <div>
            <h2 id="customer-payment-due">
              {money(bookingPayments(payment).initial)} due{" "}
              <time dateTime={expiry.toISOString()}>{due} at {deadlineClock.format(expiry)} PHT</time>
            </h2>
            <p>{bookingTitle(payment)} · GCash payment</p>
          </div>
          <Link href={`/booking/${payment.id}#gcash-payment`} className="button button-lime button-small">
            Continue payment <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      ) : expired ? (
        <section className={styles.paymentNotice} aria-labelledby="customer-payment-expired">
          <span className={styles.iconTile}><Clock3 size={20} aria-hidden="true" /></span>
          <div role="status">
            <h2 id="customer-payment-expired">Payment hold expired</h2>
            <p>If you already paid, check the booking for instructions before paying again.</p>
          </div>
          <Link href={`/booking/${expired.id}`} className="button button-lime button-small">View booking details</Link>
        </section>
      ) : next && !playerHome ? (
        <section className={styles.nextBooking} aria-labelledby="player-next-booking">
          <span className={styles.iconTile}><CalendarDays size={20} aria-hidden="true" /></span>
          <div>
            <h2 id="player-next-booking">Next booking</h2>
            <p>{bookingTitle(next)} · {bookingDate(next)} · {bookingTime(next)}</p>
            {next.status === "awaiting_verification" && <p>Staff are verifying your GCash reference.</p>}
          </div>
          <Link href={`/booking/${next.id}`} className="button button-lime button-small">
            View next booking <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>
      ) : null}
      {paymentUnavailable && !payment && (
        <div className="dashboard-feedback" role="status">
          <p>Payment status couldn’t be checked.</p>
          <DashboardRetry label="Retry payment status" />
        </div>
      )}

      <div className={styles.columns}>
        <section aria-labelledby="customer-upcoming">
          <header className={styles.sectionHeader}>
            <h2 id="customer-upcoming">{upcoming.some(({ booking_date }) => booking_date === today) ? "Today and upcoming" : "Upcoming bookings"}</h2>
            <DashboardLink href="/my-bookings/all?view=all" prefetchOnIntent={false} className={styles.textLink}>
              {playerHome ? "View all" : "All bookings"} <ArrowUpRight size={15} aria-hidden="true" />
            </DashboardLink>
          </header>
          {bookingsUnavailable ? (
            <div className="dashboard-feedback" role="status">
              <p>Upcoming bookings couldn’t load.</p>
              <DashboardRetry label="Retry bookings" />
            </div>
          ) : upcoming.length ? (
            <ul className={playerHome ? styles.tickets : `panel ${styles.bookings}`} role="list">
              {upcoming.map((booking) => {
                const title = bookingTitle(booking);
                const date = bookingDate(booking);
                const time = bookingTime(booking);
                const { balance } = bookingPayments(booking);
                const inProgress = booking.booking_date === today && booking.start_hour <= hour
                  && booking.start_hour + booking.duration > hour && booking.status === "confirmed";
                const statusId = `booking-status-${booking.id}`;
                return (
                  <li key={booking.id}>
                    <DashboardLink href={`/booking/${booking.id}`} prefetchOnIntent={false} className={styles.booking}
                      aria-label={`View booking for ${title}, ${date}, ${time}`} aria-describedby={statusId}>
                      <div className={styles.dateTile} aria-hidden="true">
                        <span>{formatDate(booking.booking_date, { month: "short" })}</span>
                        <strong>{formatDate(booking.booking_date, { day: "numeric" })}</strong>
                        {playerHome && <span>{formatDate(booking.booking_date, { weekday: "short" })}</span>}
                      </div>
                      <div className={styles.bookingInfo}>
                        <h3>{title}{booking.booking_type === "open_play" && (
                          <span> · {booking.participant_count} {booking.participant_count === 1 ? "pass" : "passes"}</span>
                        )}</h3>
                        <p>{playerHome ? <Clock3 size={14} aria-hidden="true" /> : `${date} · `}{time}</p>
                        <div id={statusId}>
                          <div className={styles.bookingStatuses}>
                            <span className={styles.status} data-tone={booking.status === "confirmed" ? "green" : "amber"}>
                              {bookingStatusLabel(booking)}
                            </span>
                            {inProgress && <span className={styles.status}>In progress</span>}
                          </div>
                          {booking.status === "confirmed" && (
                            <p>{balance > 0 ? `${money(balance)} balance at the venue` : "Fully paid"}</p>
                          )}
                          {playerHome && booking.status === "awaiting_verification" && <p>Staff are verifying your GCash reference.</p>}
                        </div>
                      </div>
                      <ChevronRight className={styles.bookingAction} size={19} aria-hidden="true" />
                    </DashboardLink>
                  </li>
                );
              })}
            </ul>
          ) : playerHome ? (
            <div className={styles.emptyCourt}>
              <h3>No upcoming bookings</h3>
              <p>Pick a time for your next game.</p>
              <Link href="/book" className={styles.textLink}>
                Find a court <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className={`panel ${styles.empty}`}>
              <span className={styles.iconTile}><CalendarDays size={20} aria-hidden="true" /></span>
              <h3>No upcoming bookings</h3>
              <div className={styles.emptyActions}>
                <Link href="/book" className={`button ${payment || expired || paymentUnavailable ? "button-outline" : "button-lime"} button-small`}>
                  Reserve a court <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
                {showOpenPlay && <Link href="/book?play=open" className={styles.textLink}>Join open play</Link>}
              </div>
            </div>
          )}
        </section>
        {children}
      </div>
    </>
  );
}
