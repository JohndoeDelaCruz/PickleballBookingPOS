import { z } from "zod";
import { addDays, formatDate, formatHour } from "./booking";
import { resortPhotoPath } from "./resort-gallery";

const includedArea = z.object({
  name: z.string().trim().min(1, "Give each included area a name.").max(80),
  path: resortPhotoPath.nullable(),
  caption: z.string().trim().max(160).optional(),
});
export type IncludedArea = z.infer<typeof includedArea>;

export const resortPackageSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(1800),
  exclusions: z.string().trim().max(500).optional(),
  included_areas: z.array(includedArea).max(24).refine(areas => {
    const photos = areas.flatMap(area => area.path ? [area.path] : []);
    return new Set(photos).size === photos.length;
  }, "Choose each photo only once.").optional(),
  active: z.boolean(),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
  start_hour: z.number().int().min(0).max(23),
  duration: z.number().int().min(1).max(24),
  price_cents: z.number().int().min(100).max(100_000_000),
  included_guests: z.number().int().min(1).max(500),
  max_guests: z.number().int().min(1).max(500),
  extra_guest_cents: z.number().int().min(0).max(10_000_000),
  extra_hour_cents: z.number().int().min(0).max(10_000_000),
  max_extra_hours: z.number().int().min(0).max(12),
  gas_stove_cents: z.number().int().min(0).max(10_000_000),
  deposit_percent: z.number().int().min(1).max(100),
  revision: z.number().int().min(0).optional(),
}).refine(p => p.max_guests >= p.included_guests, { message: "Maximum guests must include the package guest allowance." });

export type ResortPackage = Omit<z.infer<typeof resortPackageSchema>, "id" | "revision"> & { id: string; revision: number };

export const resortSettingsSchema = z.object({
  booking_enabled: z.boolean(),
  guest_court_day_rate: z.number().positive().max(100000),
  guest_court_evening_rate: z.number().positive().max(100000),
  evening_start_hour: z.number().int().min(0).max(23),
  court_open_hour: z.number().int().min(0).max(23),
  court_close_hour: z.number().int().min(1).max(24),
  revision: z.number().int().min(0),
}).refine(s => s.court_close_hour > s.court_open_hour, { message: "Court closing time must be after opening time." });

export type ResortSettings = z.infer<typeof resortSettingsSchema>;
export const resortBookingSchema = z.object({
  package_revision: z.number().int().nonnegative().optional(),
  package_id: z.uuid(), date: z.iso.date(), guests: z.number().int().min(1).max(500),
  extra_hours: z.number().int().min(0).max(12), gas_stove: z.boolean(),
  name: z.string().trim().min(2).max(100), phone: z.string().trim().regex(/^(\+63|0)9[0-9]{9}$/, "Enter a valid Philippine mobile number."),
  full_payment: z.boolean(), expected_total_cents: z.number().int().positive(),
  staff_method: z.enum(["cash", "gcash"]).optional(), reference: z.string().optional(),
});

export const guestCourtSchema = z.object({
  resort_booking_id: z.uuid(), court_id: z.number().int().positive(), date: z.iso.date(),
  start: z.number().int().min(0).max(23), duration: z.number().int().min(1).max(4),
  quantity: z.number().int().min(0).max(100), expected_total_cents: z.number().int().positive(),
  staff_method: z.enum(["cash", "gcash"]).optional(), reference: z.string().optional(),
});

export type ResortStatus = "awaiting_payment" | "awaiting_verification" | "confirmed" | "cancelled" | "expired" | "no_show";
export const resortStatusLabels: Record<ResortStatus, string> = {
  awaiting_payment: "Awaiting payment", awaiting_verification: "Payment under review",
  confirmed: "Confirmed", cancelled: "Cancelled", expired: "Expired", no_show: "No-show",
};

export type ResortBooking = {
  included_areas?: IncludedArea[] | null;
  package_description?: string | null;
  exclusions?: string | null;
  id: string; reference: string; user_id: string | null; package_id: string; package_name: string;
  start_at: string; end_at: string; guest_count: number; extra_hours: number; gas_stove: boolean;
  package_cents: number; extra_guest_total_cents: number; extra_hour_total_cents: number; gas_stove_total_cents: number;
  total_cents: number; initial_payment_cents: number; paid_cents: number; status: ResortStatus;
  hold_expires_at: string | null; payment_reference: string | null; customer_name: string; customer_phone: string; created_at: string;
};

export function resortQuote(p: ResortPackage, guests: number, hours: number, gas: boolean) {
  const additionalGuests = Math.max(0, guests - p.included_guests);
  const guestCents = additionalGuests * p.extra_guest_cents;
  const hourCents = hours * p.extra_hour_cents;
  const gasCents = gas ? p.gas_stove_cents : 0;
  const total = p.price_cents + guestCents + hourCents + gasCents;
  return { additionalGuests, guestCents, hourCents, gasCents, total, deposit: Math.ceil(total * p.deposit_percent / 100) };
}

export function resortPackageTime(p: Pick<ResortPackage, "start_hour" | "duration">, extraHours = 0) {
  const end = p.start_hour + p.duration + extraHours;
  const days = Math.floor(end / 24);
  const suffix = days === 1 ? " (next day)" : days > 1 ? ` (${days} days later)` : "";
  return `${formatHour(p.start_hour)} – ${formatHour(end % 24)}${suffix}`;
}

export function resortStayFilters(now: Date) {
  // Stay timestamps are Manila wall time. Payment deadlines are absolute instants.
  return {
    localNow: new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 19),
    active: `status.in.(confirmed,awaiting_verification),and(status.eq.awaiting_payment,hold_expires_at.gt.${now.toISOString()})`,
  };
}

export function resortStayTime(booking: Pick<ResortBooking, "start_at" | "end_at">) {
  const startDate = booking.start_at.slice(0, 10), endDate = booking.end_at.slice(0, 10);
  const startHour = Number(booking.start_at.slice(11, 13)), endHour = Number(booking.end_at.slice(11, 13));
  return `${formatDate(startDate)} · ${formatHour(startHour)} – ${endDate === startDate ? "" : `${formatDate(endDate)} · `}${formatHour(endHour)}`;
}

export function resortStayDates(booking: Pick<ResortBooking, "start_at" | "end_at">) {
  const end = booking.end_at.slice(11, 19) === "00:00:00" ? addDays(booking.end_at.slice(0, 10), -1) : booking.end_at.slice(0, 10);
  const dates: string[] = [];
  for (let date = booking.start_at.slice(0, 10); date <= end; date = addDays(date, 1)) dates.push(date);
  return dates;
}

export function resortGuestCourtTotal(settings: ResortSettings, start: number, duration: number, quantity: number, unitPrice: number) {
  let cents = 0;
  for (let hour = start; hour < start + duration; hour++) {
    cents += Math.round((hour < settings.evening_start_hour ? settings.guest_court_day_rate : settings.guest_court_evening_rate) * 100);
  }
  return cents + Math.round(unitPrice * 100) * quantity;
}
