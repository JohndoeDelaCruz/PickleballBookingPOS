"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Clock3, Info, Mail, MapPin, Phone } from "lucide-react";
import { cancelResort, resortPayment } from "@/app/resort/actions";
import { BookingDate } from "@/components/booking-layout";
import { PackageInclusions } from "@/components/resort-photos";
import { ReservationPayment, useHoldRemaining } from "@/components/reservation-payment";
import { GuestCourtForm } from "@/components/resort-booking-detail";
import { formatDate, formatHour, money } from "@/lib/booking";
import { courtName, type Court } from "@/lib/courts";
import { resortStatusLabels, type ResortBooking, type ResortSettings } from "@/lib/resort";
import { statusLabels, type Booking, type VenueSettings } from "@/lib/types";
import ticket from "@/components/booking-layout.module.css";
import detail from "@/components/booking-detail.module.css";
import styles from "./stay-detail.module.css";

type LinkedCourt = Pick<Booking, "id" | "court_id" | "booking_date" | "start_hour" | "duration" | "status" | "total_amount">;

function pesos(cents: number) {
  return money(cents / 100);
}

function StayTime({ timestamp }: { timestamp: string }) {
  return (
    <time dateTime={timestamp}>
      {formatDate(timestamp.slice(0, 10), { month: "short", day: "numeric", year: "numeric" })}
      {" · "}<strong>{formatHour(Number(timestamp.slice(11, 13)))}</strong>
    </time>
  );
}

function PaymentSummary({ booking: b }: { booking: ResortBooking }) {
  const paying = b.status === "awaiting_payment";
  const reviewing = b.status === "awaiting_verification";
  const later = b.total_cents - b.initial_payment_cents;
  return (
    <section className={detail.card} aria-labelledby="payment-summary">
      <h2 id="payment-summary" className={detail.heading}>Payment summary</h2>
      <div className={detail.charges}>
        <dl>
          <div><dt>Package</dt><dd>{pesos(b.package_cents)}</dd></div>
          <div><dt>Additional guests</dt><dd>{pesos(b.extra_guest_total_cents)}</dd></div>
          <div>
            <dt>Additional hours{b.extra_hours > 0 && ` (×${b.extra_hours})`}</dt>
            <dd>{pesos(b.extra_hour_total_cents)}</dd>
          </div>
          <div><dt>Gas stove{b.gas_stove && " rental"}</dt><dd>{pesos(b.gas_stove_total_cents)}</dd></div>
        </dl>
        <div><span>Stay total</span><strong>{pesos(b.total_cents)}</strong></div>
        <dl>
          <div><dt>Payment option</dt><dd>{later > 0 ? "Deposit" : "Full payment"}</dd></div>
          <div><dt>Payment received</dt><dd>{pesos(b.paid_cents)}</dd></div>
          {(paying || reviewing) && (
            <>
              <div><dt>{paying ? "Pay now" : "Under review"}</dt><dd>{pesos(b.initial_payment_cents)}</dd></div>
              <div><dt>Balance after verification</dt><dd>{pesos(later)}</dd></div>
            </>
          )}
          {b.status === "confirmed" && (
            <div><dt>Outstanding balance</dt><dd>{pesos(b.total_cents - b.paid_cents)}</dd></div>
          )}
        </dl>
      </div>
    </section>
  );
}

function StayNotice({ booking: b }: { booking: ResortBooking }) {
  const balance = b.total_cents - b.paid_cents;
  if (b.status === "confirmed") {
    return (
      <div className={`success-message ${styles.success}`}>
        <Check size={19} aria-hidden="true" />
        <span>{balance > 0
          ? `Your stay is confirmed. Settle the remaining ${pesos(balance)} with the venue before your stay.`
          : "Your stay is confirmed and fully paid."}</span>
      </div>
    );
  }
  if (b.status === "awaiting_verification") {
    return (
      <div className="notice">
        <Clock3 size={18} aria-hidden="true" />
        <span>We received your GCash reference. The venue will verify your payment before confirming your stay.</span>
      </div>
    );
  }
  if (b.status === "awaiting_payment") return null;
  return (
    <div className="notice notice-warning" role="status">
      <Info size={18} aria-hidden="true" />
      <span>{b.status === "expired"
        ? "Your hold expired. If you already paid, contact the venue with your reservation and GCash references before paying again."
        : "Contact the venue with your reservation reference if you have questions about payments."}</span>
    </div>
  );
}

function StayCourts({ linked, venue }: { linked: LinkedCourt[]; venue: VenueSettings }) {
  return (
    <section className={`${detail.card} ${styles.courts}`}>
      <h2>Court bookings</h2>
      {linked.map(court => (
        <Link key={court.id} href={`/booking/${court.id}`}>
          <div>
            <strong>{courtName(venue.courts, court.court_id)}</strong>
            <span className={ticket.status} data-status={court.status}>{statusLabels[court.status]}</span>
          </div>
          <span>{formatDate(court.booking_date)} · {formatHour(court.start_hour)} – {formatHour(court.start_hour + court.duration)}</span>
          <strong>{money(court.total_amount)}</strong>
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      ))}
    </section>
  );
}

export function StayDetail({ booking, venue, settings, courts, linked, owner }: {
  booking: ResortBooking;
  venue: VenueSettings;
  settings: ResortSettings | null;
  courts: Court[];
  linked: LinkedCourt[];
  owner: boolean;
}) {
  const router = useRouter();
  const remaining = useHoldRemaining(booking.status === "awaiting_payment" ? booking.hold_expires_at : null);
  const b: ResortBooking = remaining === 0 ? { ...booking, status: "expired" } : booking;
  const canPay = owner && b.status === "awaiting_payment";
  const arrival = b.start_at.slice(0, 10);
  const later = b.total_cents - b.initial_payment_cents;
  const deadline = b.hold_expires_at && new Date(b.hold_expires_at).toLocaleString("en-PH", {
    timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
  });
  useEffect(() => {
    if (booking.status !== "awaiting_payment" && booking.status !== "awaiting_verification") return;
    const timer = setInterval(() => router.refresh(), 30000);
    return () => clearInterval(timer);
  }, [booking.status, router]);

  const venueInfo = (
    <section className={`${detail.card} ${detail.venue}`}>
      <h2>Resort contact</h2>
      <p className={detail.location}>
        <MapPin size={17} aria-hidden="true" />
        {[venue.name, venue.address, venue.city].filter(Boolean).join(" · ")}
      </p>
      {(venue.phone || venue.email) && (
        <div className={detail.contact}>
          {venue.phone && <a href={`tel:${venue.phone}`}><Phone size={16} aria-hidden="true" />Call venue</a>}
          {venue.email && <a href={`mailto:${venue.email}`}><Mail size={16} aria-hidden="true" />Email our team</a>}
        </div>
      )}
    </section>
  );

  return (
    <div className={detail.layout}>
      <section className={detail.card} aria-labelledby="stay-title">
        <div className={detail.session}>
          <BookingDate date={arrival} />
          <div className={detail.slot}>
            <div className={detail.title}>
              <h2 id="stay-title">{b.package_name}</h2>
              <span className={ticket.status} data-status={b.status}>{resortStatusLabels[b.status]}</span>
            </div>
            <div className={styles.times}>
              <span>Check-in</span><StayTime timestamp={b.start_at} />
              <span>Checkout</span><StayTime timestamp={b.end_at} />
            </div>
            <span>{b.guest_count} {b.guest_count === 1 ? "guest" : "guests"} · Philippine time</span>
          </div>
        </div>
        <dl className={detail.details}>
          <div><dt>Reservation reference</dt><dd>{b.reference}</dd></div>
          <div><dt>Guest name</dt><dd>{b.customer_name}</dd></div>
          {b.customer_phone && <div><dt>Mobile</dt><dd>{b.customer_phone}</dd></div>}
          {b.payment_reference && <div><dt>GCash reference</dt><dd>{b.payment_reference}</dd></div>}
        </dl>
        <div className={detail.feedback}><StayNotice booking={b} /></div>
        <PackageInclusions areas={b.included_areas} description={b.package_description} />
      </section>

      <div id="stay-payment" className={`${detail.side} ${detail.more} ${styles.payment}`}>
        {canPay ? (
          <ReservationPayment
            venue={venue}
            amount={b.initial_payment_cents / 100}
            remaining={remaining}
            instructions={[
              deadline ? ` The deadline is ${deadline} PHT.` : "",
              later > 0 ? ` Pay the remaining ${pesos(later)} before your stay.` : "",
            ].join("")}
            onPayment={reference => resortPayment(b.id, reference)}
            onCancel={() => cancelResort(b.id)}
            cancelTitle="Cancel resort reservation?"
            cancelMessage={`This will release your ${b.package_name} reservation for ${formatDate(arrival)}.`}
          />
        ) : <PaymentSummary booking={b} />}
        {!canPay && venueInfo}
      </div>

      <div className={detail.more}>
        {canPay && <PaymentSummary booking={b} />}
        {linked.length > 0 && <StayCourts linked={linked} venue={venue} />}
        {owner && b.status === "confirmed" && (settings
          ? <GuestCourtForm customer booking={b} settings={settings} venue={venue} courts={courts} staff={false} />
          : <p className="notice" role="status">Guest court hours couldn’t be loaded. Refresh to try again.</p>)}
        {canPay && venueInfo}
      </div>
    </div>
  );
}
