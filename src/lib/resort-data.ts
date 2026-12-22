import { cache } from "react";
import { createClient } from "./supabase/server";
import type { ResortBooking, ResortPackage, ResortSettings } from "./resort";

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
