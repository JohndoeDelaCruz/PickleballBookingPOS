import { z } from "zod";
import type { Booking } from "./types";

export type Court = { id: number; name: string; active: boolean; revision: number };
export const defaultCourts: Court[] = [
  { id: 1, name: "Court 1", active: true, revision: 0 },
  { id: 2, name: "Court 2", active: true, revision: 0 },
];
export const courtSchema = z.object({
  id: z.number().int().min(1).max(32767).nullable(),
  name: z.string().trim().min(1, "Enter a court name.").max(60),
  active: z.boolean(),
  revision: z.number().int().min(0).nullable(),
});
export const deleteCourtSchema = z.object({
  id: z.number().int().min(1).max(32767),
  revision: z.number().int().min(0),
});
export const historyFilters = ["all", "upcoming", "cancelled", "expired", "blocked"] as const;
export type HistoryFilter = typeof historyFilters[number];
export const historyPageSize = 5;
export const courtHistorySchema = z.object({
  id: deleteCourtSchema.shape.id,
  filter: z.enum(historyFilters),
  page: z.number().int().min(1).max(100000),
});
export type CourtHistoryPage = {
  counts: Record<HistoryFilter, number>;
  entries: Pick<Booking, "id" | "reference" | "booking_date" | "start_hour" | "duration" |
    "customer_name" | "status" | "payment_rejected_at" | "no_show_at">[];
};
export function activeCourts(courts: Court[] = defaultCourts) {
  return courts.filter((court) => court.active);
}
export function courtPhoto() {
  return "/images/casa-court-overhead.webp";
}
export function courtName(courts: Court[] | undefined, id: number | null) {
  return courts?.find((court) => court.id === id)?.name ?? `Court ${id}`;
}
export function calendarCourts(courts: Court[], bookings: { court_id: number | null }[]) {
  return courts.filter((court) => court.active || bookings.some((b) => b.court_id === court.id));
}
