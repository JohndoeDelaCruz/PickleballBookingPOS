"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { bookingError } from "@/lib/customer-request";
import { guestCourtSchema, resortBookingSchema, resortPackageSchema, resortSettingsSchema } from "@/lib/resort";

function refreshResort() {
  revalidatePath("/", "layout");
}

export async function reserveResort(input: unknown) {
  const result = resortBookingSchema.safeParse(input);
  if (!result.success) return { error: result.error.issues[0].message };
  const p = result.data;
  const db = await createClient();
  const versioned = p.package_revision !== undefined;
  const { data, error } = await db.rpc(versioned ? "reserve_resort_package" : "reserve_resort", {
    ...(versioned && { p_revision: p.package_revision }),
    p_package: p.package_id, p_date: p.date, p_guests: p.guests, p_extra_hours: p.extra_hours,
    p_gas: p.gas_stove, p_name: p.name, p_phone: p.phone, p_full_payment: p.full_payment, p_expected_total_cents: p.expected_total_cents, p_staff_method: p.staff_method ?? null, p_reference: p.reference ?? null,
  });
  if (error || typeof data !== "string") return { error: error ? bookingError(error) : "Couldn’t reserve the resort." };
  refreshResort();
  return { id: data };
}

export async function resortPayment(id: string, reference: string) {
  if (!z.uuid().safeParse(id).success || !/^[a-zA-Z0-9 -]{6,40}$/.test(reference.trim())) return { error: "Enter a valid GCash reference." };
  const db = await createClient();
  const { error } = await db.rpc("submit_resort_payment", { p_booking: id, p_reference: reference.trim() });
  if (error) return { error: bookingError(error) };
  refreshResort();
  return { success: true };
}

export async function cancelResort(id: string) {
  if (!z.uuid().safeParse(id).success) return { error: "Choose a valid reservation." };
  const db = await createClient();
  const { error } = await db.rpc("cancel_resort_booking", { p_booking: id });
  if (error) return { error: bookingError(error) };
  refreshResort();
  return { success: true };
}

export async function reserveGuestCourt(input: unknown) {
  const result = guestCourtSchema.safeParse(input);
  if (!result.success) return { error: result.error.issues[0].message };
  const p = result.data;
  const db = await createClient();
  const { data, error } = await db.rpc("reserve_resort_guest_court", {
    p_booking: p.resort_booking_id, p_court: p.court_id, p_date: p.date,
    p_start: p.start, p_duration: p.duration, p_quantity: p.quantity, p_expected_total_cents: p.expected_total_cents, p_staff_method: p.staff_method ?? null, p_reference: p.reference ?? null,
  });
  if (error || typeof data !== "string") return { error: error ? bookingError(error) : "Couldn’t reserve court time." };
  refreshResort();
  return { id: data };
}

export async function saveResortPackage(input: unknown) {
  const parsed = resortPackageSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { revision, ...p } = parsed.data;
  const db = await createClient();
  if (p.included_areas?.length || p.exclusions) {
    const { error } = await db.from("resort_packages").select("included_areas,exclusions").limit(0);
    if (error) return { error: "Package photos are unavailable. Check that migration 078 is installed." };
  }
  const { error } = await db.rpc("save_resort_package", { p_package: p, p_revision: revision ?? null });
  if (error) return { error: bookingError(error) };
  refreshResort();
  return { success: true };
}

export async function saveResortSettings(input: unknown) {
  const parsed = resortSettingsSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { revision, ...settings } = parsed.data;
  const db = await createClient();
  const { error } = await db.rpc("save_resort_settings", { p_settings: settings, p_revision: revision });
  if (error) return { error: bookingError(error) };
  refreshResort();
  return { success: true };
}

export async function markCourtNoShow(id: string) {
  if (!z.uuid().safeParse(id).success) return { error: "Choose a valid court reservation." };
  const db = await createClient();
  const { error } = await db.rpc("staff_mark_booking_no_show", { p_booking: id });
  if (error) return { error: bookingError(error) };
  refreshResort();
  return { success: true };
}

export async function staffResortAction(id: string, action: string, method = "gcash", reference = "") {
  if (!z.uuid().safeParse(id).success || !["verify", "reject", "cancel", "no_show", "balance"].includes(action) || !["gcash", "cash"].includes(method)) return { error: "Choose a valid reservation action." };
  const db = await createClient();
  const { error } = await db.rpc("staff_resort_action", { p_booking: id, p_action: action, p_reference: reference.trim(), p_method: method });
  if (error) return { error: bookingError(error) };
  refreshResort();
  return { success: true };
}
