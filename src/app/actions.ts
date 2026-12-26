"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { bookingSchema, openPlaySchema, upcomingBookingFilters } from "@/lib/booking";
import { getVenue } from "@/lib/data";
import { financeBookingSchema, financeDaySchema } from "@/lib/finance";
import { z } from "zod";
import { balancePaymentSchema } from "@/lib/payment";
import { venueSectionPatch, type VenueSectionField, type VenueSectionPatch } from "@/lib/venue-setting";
import type { VenueSettings } from "@/lib/types";
import { scheduleConfigSchema } from "@/lib/schedule";
import { courtHistorySchema, courtSchema, deleteCourtSchema, historyFilters, historyPageSize,
  type Court, type CourtHistoryPage } from "@/lib/courts";
import {
  bookingError,
  requestCustomerBooking,
  type CustomerBookingAction,
  type CustomerBookingResult,
} from "@/lib/customer-request";

export async function getCourtHistory(input: unknown): Promise<CourtHistoryPage | null> {
  const parsed = courtHistorySchema.safeParse(input);
  if (!parsed.success) return null;
  const { id, filter, page } = parsed.data;
  try {
    const db = await staffClient();
    const now = new Date();
    const { dateFilter, statusFilter } = upcomingBookingFilters(now);
    const offset = (page - 1) * historyPageSize;
    // Match delete_court's full history check. Only load names for the requested page.
    const results = await Promise.all(historyFilters.map(async category => {
      const selected = category === filter;
      const query = db.from("bookings")
        .select("id,reference,booking_date,start_hour,duration,customer_name,status,payment_rejected_at,no_show_at,hold_expires_at",
          { count: "exact", head: !selected })
        .eq("court_id", id);
      if (category === "upcoming") query.or(dateFilter).or(statusFilter);
      else if (category === "expired") query.or(`status.eq.expired,and(status.eq.awaiting_payment,hold_expires_at.lte.${now.toISOString()})`);
      else if (category !== "all") query.eq("status", category);
      if (selected) query.order("booking_date", { ascending: category === "upcoming" })
        .order("start_hour", { ascending: category === "upcoming" }).order("id")
        .range(offset, offset + historyPageSize - 1);
      const { data, count, error } = await query;
      if (error || count === null) throw new Error("Court history unavailable");
      return { category, count, data };
    }));
    const counts = Object.fromEntries(results.map(r => [r.category, r.count])) as CourtHistoryPage["counts"];
    const rows = results.find(r => r.category === filter)?.data ?? [];
    const entries = rows.map(({ hold_expires_at, ...row }) => ({
      ...row,
      status: row.status === "awaiting_payment" && hold_expires_at && Date.parse(hold_expires_at) <= now.getTime()
        ? "expired" : row.status,
    }));
    return { counts, entries };
  } catch {
    return null;
  }
}

export async function deleteCourt(input: unknown): Promise<{ deletedId?: number; error?: string }> {
  const parsed = deleteCourtSchema.safeParse(input);
  if (!parsed.success) return { error: "Reload the courts before deleting one." };
  try {
    const db = await staffClient();
    const { data, error } = await db.rpc("delete_court", {
      p_id: parsed.data.id, p_revision: parsed.data.revision,
    });
    if (error) return { error: error.message.startsWith("Booking:")
      ? bookingError(error)
      : error.code === "PGRST202"
        ? "Court deletion needs the latest database update. Apply migration 015 in Supabase first."
        : "The court could not be deleted. Refresh the courts and try again." };
    if (data?.id !== parsed.data.id) return { error: "The court could not be deleted. Refresh the courts and try again." };
    revalidatePath("/", "layout");
    return { deletedId: data.id };
  } catch (error) { return { error: (error as Error).message }; }
}

export async function saveCourt(input: unknown): Promise<{ court?: Court; error?: string }> {
  const parsed = courtSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const db = await staffClient();
    const c = parsed.data;
    const { data, error } = await db.rpc("save_court", {
      p_id: c.id, p_name: c.name, p_active: c.active, p_revision: c.revision,
    });
    if (error) return { error: error.message.startsWith("Booking:")
      ? bookingError(error) : "Court changes could not be saved. Please check that court management is set up and try again." };
    revalidatePath("/", "layout");
    return { court: data as Court };
  } catch (error) { return { error: (error as Error).message }; }
}
async function customerRequest(
  action: CustomerBookingAction,
  input: unknown,
  validationError?: string,
): Promise<CustomerBookingResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { error: "Please sign in before continuing." };
    return await requestCustomerBooking(
      supabase,
      action,
      input,
      validationError,
    );
  } catch {
    return {
      error: "We couldn’t complete that request. Please refresh and try again.",
    };
  }
}

export async function reserveCourt(input: unknown) {
  const parsed = bookingSchema.safeParse(input);
  const result = await customerRequest(
    "reserve_court",
    parsed.success ? parsed.data : null,
    parsed.success ? undefined : parsed.error.issues[0].message,
  );
  if (result.error) return result;
  revalidatePath("/book");
  revalidatePath("/my-bookings/all");
  revalidatePath("/admin/finance");
  return result;
}

export async function reserveOpenPlay(input: unknown, walkIn = false) {
  const parsed = openPlaySchema.safeParse(input);
  if (!walkIn) {
    const result = await customerRequest(
      "reserve_open_play",
      parsed.success ? parsed.data : null,
      parsed.success ? undefined : parsed.error.issues[0].message,
    );
    if (result.error) return result;
    revalidatePath("/book");
    revalidatePath("/admin");
    revalidatePath("/my-bookings/all");
    revalidatePath("/admin/finance");
    return result;
  }
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!(await getVenue()).openPlayReady)
    return { error: "Open-play reservations aren’t available yet." };
  try {
    const supabase = await staffClient();
    const p = parsed.data;
    if (p.start_hour === undefined)
      return { error: "Choose an open-play session." };
    const finance = financeBookingSchema.safeParse(input);
    if (!finance.success) return { error: finance.error.issues[0].message };
    const { data, error } = await supabase.rpc(
      "reserve_staff_equipment_booking",
      {
        p_payment_option: p.payment_option,
        p_kind: "open_play",
        p_rental: p.equipment_rental,
        p_quantity: p.equipment_quantity ?? Number(p.equipment_rental),
        p_date: p.booking_date,
        ...(p.start_hour === undefined ? {} : { p_start: p.start_hour }),
        p_people: p.participant_count,
        p_name: p.customer_name,
        p_phone: p.customer_phone,
        p_method: finance.data.payment_method,
        p_notes: finance.data.finance_notes,
      },
    );
    if (error) return { error: bookingError(error) };
    revalidatePath("/book");
    revalidatePath("/admin");
    revalidatePath("/my-bookings/all");
    revalidatePath("/admin/finance");
    return { id: data as string };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function submitPayment(bookingId: string, reference: string) {
  const parsed = z
    .object({
      booking_id: z.uuid(),
      reference: z
        .string()
        .trim()
        .regex(
          /^[a-zA-Z0-9 -]{6,40}$/,
          "Enter a valid GCash reference number (6–40 characters).",
        ),
    })
    .safeParse({ booking_id: bookingId, reference });
  const result = await customerRequest(
    "payment",
    parsed.success ? parsed.data : null,
    parsed.success ? undefined : parsed.error.issues[0].message,
  );
  if (result.error) return result;
  revalidatePath(`/booking/${bookingId}`);
  revalidatePath("/my-bookings/all");
  revalidatePath("/admin/finance");
  return result;
}

export async function cancelBooking(bookingId: string) {
  const parsed = z.uuid().safeParse(bookingId);
  const result = await customerRequest(
    "cancel",
    parsed.success ? { booking_id: parsed.data } : null,
    parsed.success ? undefined : "Choose a valid reservation.",
  );
  if (result.error) return result;
  revalidatePath("/my-bookings/all");
  revalidatePath(`/booking/${bookingId}`);
  revalidatePath("/admin/finance");
  return result;
}

async function staffClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in.");
  const { data } = await supabase.rpc("is_staff");
  if (!data) throw new Error("Staff access is required.");
  return supabase;
}

export async function saveVenueSection(section: unknown, changes: unknown, previous: unknown): Promise<
  { saved: VenueSectionPatch; error?: never; field?: never } |
  { saved?: never; error: string; field?: VenueSectionField }
> {
  try {
    const supabase = await staffClient();
    const { data, error: readError } = await supabase.from("venue_settings").select("*").eq("id", true).single();
    if (readError || !data) return { error: "Saved settings couldn’t load. Try again." };
    const current = data as VenueSettings;
    const parsed = venueSectionPatch(current, section, changes);
    if (!parsed.data) return { error: parsed.error, field: parsed.field };
    const expected = z.record(z.string(), z.unknown()).safeParse(previous);
    const fields = Object.keys(parsed.data) as VenueSectionField[];
    const conflict = "These settings changed elsewhere. Reload the page to see the current values.";
    if (!expected.success || fields.some((field) =>
      !Object.hasOwn(expected.data, field) || current[field] !== expected.data[field]))
      return { error: conflict };

    let update = supabase.from("venue_settings").update(parsed.data).eq("id", true);
    for (const field of fields) {
      const value = current[field];
      update = value === null ? update.is(field, null) : update.eq(field, value);
    }
    const { error, data: saved } = await update.select("id").maybeSingle();
    if (error)
      return {
        error: error.message.includes("Booking:")
          ? bookingError(error)
          : "These changes couldn’t be saved. Try again.",
      };
    if (!saved) return { error: conflict };
    revalidatePath("/", "layout");
    return { saved: parsed.data };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function saveSchedule(input: unknown, expected: unknown) {
  const parsed = scheduleConfigSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const previous =
    expected === null
      ? { success: true as const, data: null }
      : scheduleConfigSchema.safeParse(expected);
  if (!previous.success)
    return { error: "Reload your saved schedule before making changes." };
  try {
    const supabase = await staffClient();
    const { error } = await supabase.rpc("save_booking_schedule", {
      p_config: parsed.data,
      p_expected: previous.data,
    });
    if (error)
      return {
        error: error.message.includes("Booking:")
          ? bookingError(error)
          : "The schedule could not be saved. Check that the latest database migration has been applied.",
      };
    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function staffSetStatus(
  id: string,
  status: "confirmed" | "cancelled",
) {
  if (!["confirmed", "cancelled"].includes(status))
    return { error: "Invalid booking status." };
  try {
    const supabase = await staffClient();
    const { error } = await supabase.rpc("staff_update_booking", {
      p_booking: id,
      p_status: status,
    });
    if (error) return { error: bookingError(error) };
    revalidatePath("/admin");
    revalidatePath("/staff");
    revalidatePath("/my-bookings/all");
    revalidatePath(`/booking/${id}`);
    revalidatePath("/admin/finance");
    return { success: true };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function staffCreateBooking(input: unknown, blocked: boolean) {
  const parsed = (
    blocked ? bookingSchema.omit({ customer_phone: true }) : bookingSchema
  ).safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const finance = financeBookingSchema.safeParse(input);
  if (!finance.success) return { error: finance.error.issues[0].message };
  if (!(await getVenue()).openPlayReady)
    return {
      error:
        "Apply the weekend open-play database migration before adding new bookings.",
    };
  try {
    const supabase = await staffClient();
    const p = parsed.data;
    const { error } = await supabase.rpc("reserve_staff_equipment_booking", {
      p_payment_option: blocked ? "full" : p.payment_option,
      p_kind: "court",
      p_rental: p.equipment_rental,
      p_quantity: blocked
        ? 0
        : (p.equipment_quantity ?? Number(p.equipment_rental)),
      p_court: p.court_id,
      p_date: p.booking_date,
      p_start: p.start_hour,
      p_duration: p.duration,
      p_name: p.customer_name,
      p_phone: "customer_phone" in p ? p.customer_phone : "",
      p_blocked: blocked,
      p_method: finance.data.payment_method,
      p_notes: finance.data.finance_notes,
    });
    if (error) return { error: bookingError(error) };
    revalidatePath("/admin");
    revalidatePath("/book");
    revalidatePath("/admin/finance");
    return { success: true };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function staffRecordBalance(input: unknown) {
  const parsed = balancePaymentSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const supabase = await staffClient();
    const p = parsed.data;
    const { error } = await supabase.rpc("staff_record_balance", {
      p_booking: p.booking_id,
      p_method: p.payment_method,
      p_reference: p.reference,
    });
    if (error) return { error: bookingError(error) };
    revalidatePath("/admin");
    revalidatePath("/admin/finance");
    revalidatePath("/my-bookings/all");
    revalidatePath(`/booking/${p.booking_id}`);
    return { success: true };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function saveFinanceDay(input: unknown) {
  const parsed = financeDaySchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const supabase = await staffClient();
    const p = parsed.data;
    const { error } = await supabase.rpc("staff_save_finance_day", {
      p_date: p.report_date,
      p_worker: p.worker_on_duty,
      p_notes: p.manager_notes,
    });
    if (error) return { error: bookingError(error) };
    revalidatePath("/admin/finance");
    return { success: true };
  } catch (error) {
    return { error: (error as Error).message };
  }
}

export async function saveBookingFinance(input: unknown) {
  const parsed = financeBookingSchema
    .extend({ booking_id: z.uuid() })
    .safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    const supabase = await staffClient();
    const p = parsed.data;
    const { error } = await supabase.rpc("staff_save_booking_finance", {
      p_booking: p.booking_id,
      p_method: p.payment_method,
      p_notes: p.finance_notes,
    });
    if (error) return { error: bookingError(error) };
    revalidatePath("/admin/finance");
    return { success: true };
  } catch (error) {
    return { error: (error as Error).message };
  }
}
