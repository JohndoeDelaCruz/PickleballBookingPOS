import { cache } from "react";
import { createClient } from "./supabase/server";
import { activeReservationStatusFilter, addDays } from "./booking";
import type { ResortBooking, ResortDay, ResortPackage, ResortSettings } from "./resort";

export async function getResortDay(date: string, canReviewPayments: boolean): Promise<ResortDay> {
  try {
    const db = await createClient();
    const [schedule, queue] = await Promise.all([
      db.from("resort_bookings")
        .select("id,reference,customer_name,start_at,end_at,guest_count,status")
        .lt("start_at", `${addDays(date, 1)}T00:00:00`)
        .gt("end_at", `${date}T00:00:00`)
        .or(activeReservationStatusFilter(new Date()))
        .order("start_at"),
      canReviewPayments
        ? db.from("resort_bookings").select("id", { count: "exact", head: true }).eq("status", "awaiting_verification")
        : null,
    ]);
    return {
      stays: schedule.error ? null : schedule.data as ResortDay["stays"],
      paymentsToReview: queue?.count ?? null,
    };
  } catch {
    return { stays: null, paymentsToReview: null };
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

export async function getMyResortReservations(userId: string) {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  const { data, error } = await db.from("resort_bookings").select("*").eq("user_id", userId).order("start_at", { ascending: false }).limit(100);
  return error ? null : data as ResortBooking[];
}

export async function getResortReservation(id: string) {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  const { data, error } = await db.from("resort_bookings").select("*").eq("id", id).maybeSingle();
  return error ? null : data as ResortBooking | null;
}
