import { z } from "zod";
import { settingsSchema } from "./booking";
import type { VenueSettings } from "./types";

export const individualSettingKey = z.enum([
  "hourly_rate",
  "evening_hourly_rate",
  "evening_start_hour",
  "equipment_rental_price",
  "equipment_ball_count",
  "private_court_capacity",
  "hold_minutes",
  "opening_hour",
  "closing_hour",
  "weekend_court_end_hour",
  "open_play_start_hour",
  "open_play_end_hour",
  "open_play_price",
  "open_play_capacity",
]);

export type IndividualSettingKey = z.infer<typeof individualSettingKey>;

export const venueSectionFields = {
  details: ["name", "tagline", "address", "city", "phone", "email", "facebook_url"],
  equipment: ["equipment_rental_price", "equipment_rental_hourly", "equipment_ball_count", "private_court_capacity", "hold_minutes"],
  payments: ["gcash_name", "gcash_number", "gcash_qr_url"],
  policy: ["cancellation_policy", "booking_enabled"],
} as const satisfies Record<string, readonly (keyof VenueSettings)[]>;

export type EditableVenueSection = keyof typeof venueSectionFields;
export type VenueSectionField = (typeof venueSectionFields)[EditableVenueSection][number];
export type VenueSectionPatch = Partial<Pick<VenueSettings, VenueSectionField>>;

export function isEditableVenueSection(value: unknown): value is EditableVenueSection {
  return typeof value === "string" && Object.hasOwn(venueSectionFields, value);
}

export function venueSectionPatch(current: VenueSettings, section: unknown, changes: unknown) {
  if (!isEditableVenueSection(section)) return { error: "Choose a venue settings section." };
  const input = z.record(z.string(), z.unknown()).safeParse(changes);
  if (!input.success) return { error: "Check the changes and try again." };
  const allowed: readonly VenueSectionField[] = venueSectionFields[section];
  const fields = allowed.filter((field) => Object.hasOwn(input.data, field));
  if (!fields.length || fields.length !== Object.keys(input.data).length)
    return { error: "Save only the changes in this section." };
  const shape = Object.fromEntries(fields.map((field) => [field, settingsSchema.shape[field]]));
  const parsed = z.object(shape).safeParse(input.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue.message, field: fields.find((key) => key === issue.path[0]) };
  }
  const data = parsed.data as VenueSectionPatch;
  if (data.booking_enabled === true) {
    const opening = settingsSchema.safeParse({ ...current, ...data });
    if (!opening.success) {
      const issue = opening.error.issues[0];
      return { error: issue.path[0] === "booking_enabled" ? issue.message : "Check the saved rates, hours, and payment settings before opening reservations.", field: "booking_enabled" as const };
    }
  }
  if (current.booking_enabled && (data.gcash_name === "" || data.gcash_qr_url === "")) {
    return {
      error: "Keep a GCash account name and QR image while reservations are open.",
      field: data.gcash_name === "" ? "gcash_name" as const : "gcash_qr_url" as const,
    };
  }
  return { data };
}

export function venueSettingPatch(
  current: VenueSettings,
  key: unknown,
  value: unknown,
) {
  const field = individualSettingKey.safeParse(key);
  if (!field.success)
    return { error: "Choose a numeric or time setting to apply." };
  const parsed = settingsSchema.safeParse({ ...current, [field.data]: value });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  return {
    data: { [field.data]: parsed.data[field.data] } as Partial<
      Pick<VenueSettings, IndividualSettingKey>
    >,
  };
}
