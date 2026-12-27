"use client";
import { courtName } from "@/lib/courts";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Clock3,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Info,
} from "lucide-react";
import { cancelBooking, submitPayment } from "@/app/actions";
import {
  bookingBaseAmount,
  formatDate,
  formatHour,
  money,
  equipmentBookingLabel,
} from "@/lib/booking";
import { bookingStatusLabel, type Booking, type VenueSettings } from "@/lib/types";
import { bookingPayments } from "@/lib/payment";
import { ReservationPayment, useHoldRemaining } from "./reservation-payment";
import { BookingDate } from "./booking-layout";
import ticket from "./booking-layout.module.css";
import styles from "./booking-detail.module.css";

export function BookingDetail({
  booking: b,
  venue,
  owner,
  customer = false,
}: {
  booking: Booking;
  venue: VenueSettings;
  owner: boolean;
  customer?: boolean;
}) {
  const remaining = useHoldRemaining(b.status === "awaiting_payment" ? b.hold_expires_at : null);
  const memberDiscount = Number(b.membership_discount_amount ?? 0);
  const router = useRouter();
  useEffect(() => {
    const interval = setInterval(() => router.refresh(), 30000);
    return () => clearInterval(interval);
  }, [router]);
  const awaitingPayment = b.status === "awaiting_payment" && remaining !== 0;
  const expired = b.status === "expired" || (b.status === "awaiting_payment" && remaining === 0);
  const status = expired ? "expired" : b.status;
  const openPlay = b.booking_type === "open_play";
  const payments = bookingPayments(b);
  const charges = (
    <>
      {(b.equipment_rental || memberDiscount > 0) && (
        <dl className="summary-rows equipment-cost-rows">
          <div>
            <dt>{openPlay ? "Open-play passes" : "Court subtotal"}</dt>
            <dd>{money(bookingBaseAmount(b) + memberDiscount)}</dd>
          </div>
          {memberDiscount > 0 && <div>
            <dt>Membership discount</dt><dd>−{money(memberDiscount)}</dd>
          </div>}
          {b.equipment_rental && <div>
            <dt>
              Equipment rental
              <small className="equipment-description">
                {equipmentBookingLabel(b)}
              </small>
            </dt>
            <dd>{money(b.equipment_amount)}</dd>
          </div>}
        </dl>
      )}
      <div className="summary-total">
        <span>Booking total</span>
        <strong>{money(b.total_amount)}</strong>
      </div>
      <dl className="summary-rows payment-cost-rows">
        <div>
          <dt>Payment option</dt>
          <dd>
            {b.payment_option === "reservation_fee"
              ? "Reservation fee · 50%"
              : "Full payment"}
          </dd>
        </div>
        <div>
          <dt>Verified payment</dt>
          <dd>{money(payments.paid)}</dd>
        </div>
        {status === "confirmed" ? (
          <div>
            <dt>Balance at venue</dt>
            <dd>
              <strong>{money(payments.balance)}</strong>
            </dd>
          </div>
        ) : ["awaiting_payment", "awaiting_verification"].includes(
            status,
          ) ? (
          <>
            <div>
              <dt>
                {status === "awaiting_verification"
                  ? "Payment under review"
                  : "Pay now"}
              </dt>
              <dd>{money(payments.initial)}</dd>
            </div>
            <div>
              <dt>Balance after verification</dt>
              <dd>{money(payments.later)}</dd>
            </div>
          </>
        ) : null}
        {b.balance_payment_reference && (
          <div>
            <dt>Balance payment reference</dt>
            <dd>{b.balance_payment_reference}</dd>
          </div>
        )}
      </dl>
    </>
  );
  const notices = (
    <>
      {b.status === "confirmed" && (!customer || !b.no_show_at) && (
        <div
          className="success-message"
          style={{ display: "flex", gap: 10 }}
        >
          <Check size={19} />
          <span>
            {payments.balance > 0
              ? `Your reservation fee is verified and your booking is confirmed. Please settle ${money(payments.balance)} at the venue before you play.`
              : "You’re confirmed and fully paid. We’ll see you on court!"}
          </span>
        </div>
      )}
      {b.status === "awaiting_verification" && (
        <div className="notice">
          <Clock3 size={18} />
          <span>
            <strong>Thanks! Your payment is under review.</strong>
            <br />
            Our team will check your GCash transaction and confirm your
            reservation. Your slot stays held while we review it.
          </span>
        </div>
      )}
      {expired && (
        <div className="notice notice-warning" role="status">
          <Info size={18} />
          <span>
            This unpaid hold has expired. Please make a new reservation. If
            you already paid, contact the venue with your booking and GCash
            references before paying again.
          </span>
        </div>
      )}
      {b.status === "cancelled" && b.payment_rejected_at && (
        <div className="notice notice-warning">
          <Info size={18} />
          <span>
            <strong>We couldn’t match your GCash reference to a payment.</strong>
            <br />
            Your reservation was cancelled and the slot was released. If you sent money, contact the venue with your booking and GCash references before paying again.
          </span>
        </div>
      )}
      {b.status === "cancelled" && !b.payment_rejected_at && (
        <div className="notice">
          <Info size={18} />
          <span>
            This reservation has been cancelled. For any payment or refund
            questions, please contact the venue.
          </span>
        </div>
      )}
    </>
  );

  if (!customer) {
    return (
      <div className="detail-layout">
        <div>
          <section className="panel detail-panel" aria-labelledby="booking-reference">
            <div className="detail-summary-heading">
              <div>
                <span>Booking reference</span>
                <h2 id="booking-reference">{b.reference}</h2>
              </div>
              <span className={`status-badge status-${status}`}>
                {bookingStatusLabel({ ...b, status })}
              </span>
            </div>
            <dl className="summary-rows">
              <div>
                <dt>{openPlay ? "Session" : "Court"}</dt>
                <dd>
                  {openPlay ? "Open play · shared courts" : courtName(venue.courts, b.court_id)}
                </dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{formatDate(b.booking_date)}</dd>
              </div>
              <div>
                <dt>Time (PHT)</dt>
                <dd>
                  {formatHour(b.start_hour)} –{" "}
                  {formatHour(b.start_hour + b.duration)}
                </dd>
              </div>
              <div>
                <dt>{openPlay ? "Players" : "Duration"}</dt>
                <dd>
                  {openPlay
                    ? `${b.participant_count} ${b.participant_count === 1 ? "player" : "players"} · full session access`
                    : `${b.duration} ${b.duration === 1 ? "hour" : "hours"}`}
                </dd>
              </div>
              <div>
                <dt>Player</dt>
                <dd>{b.customer_name}</dd>
              </div>
              {b.customer_phone && <div>
                <dt>Mobile</dt>
                <dd>{b.customer_phone}</dd>
              </div>}
              {b.payment_reference && (
                <div>
                  <dt>GCash reference</dt>
                  <dd>{b.payment_reference}</dd>
                </div>
              )}
            </dl>
            {charges}
            {notices}
          </section>
          <section className="panel" style={{ marginTop: 20 }}>
            <h3 style={{ fontSize: 14 }}>Before you play</h3>
            <p className="small-print">{venue.cancellation_policy}</p>
            <p className="small-print">
              {venue.address
                ? `${venue.name} · ${venue.address} ${venue.city}`
                : "Venue location details will be shared here."}
            </p>
            {venue.phone && (
              <a
                className="text-link"
                style={{ marginTop: 15 }}
                href={`tel:${venue.phone}`}
              >
                Contact the venue <ExternalLink size={13} />
              </a>
            )}
            {venue.email && (
              <a
                className="text-link"
                style={{ marginTop: 15, marginLeft: 15 }}
                href={`mailto:${venue.email}`}
              >
                Email our team <ExternalLink size={13} />
              </a>
            )}
          </section>
        </div>
      </div>
    );
  }

  const canPay = owner && awaitingPayment;
  const summary = (
    <section className={styles.card} aria-labelledby="payment-summary">
      <h2 className={styles.heading} id="payment-summary">Payment summary</h2>
      <div className={styles.charges}>{charges}</div>
    </section>
  );

  return (
    <div className={styles.layout}>
      <section className={styles.card} aria-labelledby="session-title">
        <div className={styles.session}>
          <BookingDate date={b.booking_date} />
          <div className={styles.slot}>
            <div className={styles.title}>
              <h2 id="session-title">{openPlay ? "Open play" : courtName(venue.courts, b.court_id)}</h2>
              <span className={ticket.status} data-status={b.no_show_at ? "no_show" : status}>
                {bookingStatusLabel({ ...b, status })}
              </span>
            </div>
            <strong>{formatHour(b.start_hour)} – {formatHour(b.start_hour + b.duration)} <small>PHT</small></strong>
            <span>
              {formatDate(b.booking_date)} · {b.duration} {b.duration === 1 ? "hour" : "hours"}
            </span>
          </div>
        </div>
        <dl className={styles.details}>
          <div><dt>Booking reference</dt><dd>{b.reference}</dd></div>
          {openPlay && (
            <div>
              <dt>Shared courts</dt>
              <dd>{b.participant_count} {b.participant_count === 1 ? "player" : "players"} · Full session</dd>
            </div>
          )}
          <div><dt>Player</dt><dd>{b.customer_name}</dd></div>
          {b.customer_phone && <div><dt>Mobile</dt><dd>{b.customer_phone}</dd></div>}
          {b.payment_reference && <div><dt>GCash reference</dt><dd>{b.payment_reference}</dd></div>}
        </dl>
        <div className={styles.feedback}>{notices}</div>
      </section>

      <div className={styles.side}>
        {canPay ? (
          <ReservationPayment
            venue={venue}
            amount={payments.initial}
            remaining={remaining}
            instructions={payments.later > 0
              ? ` This covers your 50% reservation fee. Pay the remaining ${money(payments.later)} at the venue before you play.`
              : ""}
            onPayment={reference => submitPayment(b.id, reference)}
            onCancel={() => cancelBooking(b.id)}
            cancelTitle={openPlay ? "Cancel open play?" : "Cancel reservation?"}
            cancelMessage={`This will release your ${openPlay ? "unpaid open-play passes" : "court"} for ${formatDate(b.booking_date)} at ${formatHour(b.start_hour)}.`}
          />
        ) : summary}
      </div>

      <div className={styles.more}>
        {canPay && summary}
        <section className={`${styles.card} ${styles.venue}`}>
          <h2>Before you play</h2>
          {venue.cancellation_policy && <p>{venue.cancellation_policy}</p>}
          <p className={styles.location}>
            <MapPin size={17} aria-hidden="true" />
            {venue.address ? `${venue.name} · ${venue.address} ${venue.city}` : "Venue location details will be shared here."}
          </p>
          {(venue.phone || venue.email) && (
            <div className={styles.contact}>
              {venue.phone && <a href={`tel:${venue.phone}`}><Phone size={16} aria-hidden="true" />Call venue</a>}
              {venue.email && <a href={`mailto:${venue.email}`}><Mail size={16} aria-hidden="true" />Email our team</a>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
