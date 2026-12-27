import { cache } from "react";
import { createClient } from "./supabase/server";
import { resortStayFilters, type ResortBooking, type ResortPackage, type ResortSettings } from "./resort";
import { addDays } from "./booking";

export type ResortDaySummary = {
  stays: Pick<ResortBooking, "id" | "reference" | "customer_name" | "start_at" | "end_at" | "guest_count" | "status">[] | null;
  pendingPayments: number | null;
};

export async function getResortDaySummary(date: string, canReview: boolean): Promise<ResortDaySummary> {
  try {
    const db = await createClient();
    // Match the same overlap and active-hold conditions used by is_resort_day_reserved.
    const [stays, payments] = await Promise.all([
      db.from("resort_bookings").select("id,reference,customer_name,start_at,end_at,guest_count,status")
        .lt("start_at", `${addDays(date, 1)}T00:00:00`).gt("end_at", `${date}T00:00:00`)
        .or(resortStayFilters(new Date()).active)
        .order("start_at"),
      canReview ? db.from("resort_bookings").select("id", { count: "exact", head: true }).eq("status", "awaiting_verification") : null,
    ]);
    return { stays: stays.error ? null : stays.data, pendingPayments: payments?.error ? null : payments?.count ?? null };
  } catch {
    return { stays: null, pendingPayments: null };
  }
}

export async function isResortDayReserved(date: string) {
  try {
    const db = await createClient();
    const { data } = await db.rpc("is_resort_day_reserved", { p_date: date });
    return data === true;
  } catch { return false; }
}

export const getResortSettings = cache(async () => {
  const db = await createClient();
  const { data, error } = await db.from("resort_settings").select("*").eq("id", true).maybeSingle();
  return error ? null : data as ResortSettings | null;
});

export const getResortPackages = cache(async (staff = false) => {
  const db = await createClient();
  let query = db.from("resort_packages").select("*").order("start_hour");
  if (!staff) query = query.eq("active", true);
  const { data, error } = await query;
  return error ? null : data as ResortPackage[];
});

export async function getMyResortReservations(userId: string, upcoming?: ReturnType<typeof resortStayFilters>) {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  let query = db.from("resort_bookings").select("*").eq("user_id", userId);
  if (upcoming) query = query.gt("end_at", upcoming.localNow).or(upcoming.active);
  const { data, error } = await query.order("start_at", { ascending: Boolean(upcoming) }).limit(100);
  return error ? null : data as ResortBooking[];
}

export async function getResortReservation(id: string) {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  const { data, error } = await db.from("resort_bookings").select("*").eq("id", id).maybeSingle();
  return error ? null : data as ResortBooking | null;
}
