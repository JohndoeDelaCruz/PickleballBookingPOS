import type { Booking } from "./types";

export const bookingSummaryColumns = "id,court_id,booking_type,participant_count,booking_date,start_hour,duration,total_amount,payment_option,initial_payment_amount,paid_amount,status,hold_expires_at";

export type BookingSummary = Pick<Booking,
  "id" | "court_id" | "booking_type" | "participant_count" | "booking_date" | "start_hour" | "duration" |
  "total_amount" | "payment_option" | "initial_payment_amount" | "paid_amount" | "status" | "hold_expires_at"
>;

export function isPlayerDashboardPath(path: string) {
  return path === "/account" || path === "/my-bookings" || path.startsWith("/my-bookings/") || path.startsWith("/booking/");
}

export function unpaidHoldDeadline(booking: BookingSummary) {
  return booking.status === "awaiting_payment" && booking.hold_expires_at
    ? Date.parse(booking.hold_expires_at)
    : undefined;
}

export function playerBookingActions(bookings: BookingSummary[], hold: BookingSummary | null, now: number) {
  const upcoming = bookings.filter((booking) => {
    const deadline = unpaidHoldDeadline(booking);
    return deadline === undefined || deadline > now;
  });
  const candidates = hold ? [hold, ...upcoming] : upcoming;
  let payment: BookingSummary | undefined;
  let soonest = Infinity;
  for (const booking of candidates) {
    const deadline = unpaidHoldDeadline(booking);
    if (deadline !== undefined && deadline > now && deadline < soonest) {
      soonest = deadline;
      payment = booking;
    }
  }
  const deadline = hold ? unpaidHoldDeadline(hold) : undefined;
  const expired = !payment && deadline !== undefined && deadline <= now ? hold : null;
  return { upcoming, payment, expired, next: upcoming[0] };
}
