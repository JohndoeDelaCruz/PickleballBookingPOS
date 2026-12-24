"use client";
import { useEffect, useState, useTransition, type ComponentProps } from "react";
import { Check, Save, Upload, Building2, Package, QrCode, ShieldCheck, CalendarDays, ArrowUpRight } from "lucide-react";
import { saveVenueSection } from "@/app/actions";
import { createClient } from "@/lib/supabase/client";
import {
  canBook,
  equipmentPackageLabel,
} from "@/lib/booking";
import type { VenueSettings } from "@/lib/types";
import { TypedSettingField } from "./typed-setting-field";
import { ScheduleEditor } from "./schedule-editor";
import { CourtManager } from "./court-manager";
import { MembershipEditor } from "./membership-editor";
import { ResortGalleryEditor } from "./resort-gallery-editor";
import { defaultCourts } from "@/lib/courts";
import { isEditableVenueSection, venueSectionFields, type EditableVenueSection, type IndividualSettingKey, type VenueSectionField } from "@/lib/venue-setting";
import { membershipPlanLabels, type MembershipPlan, type MembershipPlanId } from "@/lib/membership";
import type { ResortGallery } from "@/lib/resort-gallery";
import { WorkspacePageHeading } from "./workspace-page-heading";
import { WorkspaceTabs } from "./workspace-tabs";
import { useToast } from "./toast";

const sections = [
  { id: "details", label: "Venue details" },
  { id: "photos", label: "Resort photos" },
  { id: "courts", label: "Courts" },
  { id: "schedule", label: "Court hours & prices" },
  { id: "payments", label: "Payment details" },
  { id: "equipment", label: "Equipment rental" },
  { id: "policy", label: "Booking rules" },
  { id: "membership", label: "Membership plans" },
] as const;
type SettingsSection = (typeof sections)[number]["id"];

type SettingFieldOptions = Pick<
  ComponentProps<typeof TypedSettingField>,
  "label" | "kind" | "min" | "max" | "optional" | "hint" | "placeholder"
>;
type SaveFeedback = { error?: string; message?: string };

export function SettingsForm({ initial, courtsReady = false, membership, gallery = null }: {
  initial: VenueSettings;
  courtsReady?: boolean;
  membership: MembershipPlan[] | null;
  gallery?: ResortGallery | null;
}) {
  const canEditMembership = membership !== null;
  const availableSections = canEditMembership ? sections : sections.filter((item) => item.id !== "membership" && item.id !== "photos");
  const [venue, setVenue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [section, setSection] = useState<SettingsSection>("details");
  const [membershipPlan, setMembershipPlan] = useState<MembershipPlanId>("annual");
  const [feedback, setFeedback] = useState<Partial<Record<EditableVenueSection, SaveFeedback>>>({});
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<VenueSectionField, string>>>({});
  const [uploading, setUploading] = useState(false);
  const [pending, startTransition] = useTransition();
  const showToast = useToast();
  const editableSection = isEditableVenueSection(section) ? section : undefined;
  const activeFields = editableSection ? venueSectionFields[editableSection] : [];
  const changed = activeFields.filter((key) => venue[key] !== saved[key]);
  const hasDraft = changed.length > 0 || activeFields.some((key) => fieldErrors[key]);
  const otherDrafts = availableSections.filter(({ id }) => id !== section
    && isEditableVenueSection(id)
    && venueSectionFields[id].some((key) => venue[key] !== saved[key] || fieldErrors[key]));
  const currentFeedback = editableSection && feedback[editableSection];
  const publishedVenue = { ...saved, courts: venue.courts, schedule_config: initial.schedule_config };

  useEffect(() => {
    const syncSection = () => {
      const next = sections.find((item) => `#venue-${item.id}` === window.location.hash
        && (canEditMembership || (item.id !== "membership" && item.id !== "photos")));
      setSection(next?.id ?? "details");
    };
    syncSection();
    window.addEventListener("hashchange", syncSection);
    window.addEventListener("popstate", syncSection);
    return () => {
      window.removeEventListener("hashchange", syncSection);
      window.removeEventListener("popstate", syncSection);
    };
  }, [canEditMembership]);
  function selectSection(next: SettingsSection) {
    if (next === section) return;
    setSection(next);
    const url = new URL(window.location.href);
    url.hash = `venue-${next}`;
    window.history.pushState(null, "", url);
  }
  function clearFieldError(key: VenueSectionField) {
    setFieldErrors((old) => ({ ...old, [key]: undefined }));
  }
  function messageFor(target: EditableVenueSection, value: SaveFeedback) {
    setFeedback((old) => ({ ...old, [target]: value }));
  }
  function update<K extends keyof VenueSettings>(
    key: K,
    value: VenueSettings[K],
  ) {
    setVenue((old) => ({ ...old, [key]: value }));
    if (editableSection) messageFor(editableSection, {});
  }
  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    messageFor("payments", {});
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      messageFor("payments", { error: "Choose a PNG, JPEG, or WebP image up to 2 MB." });
      return;
    }
    setUploading(true);
    try {
      const supabase = createClient();
      const extension =
        file.type === "image/png"
          ? "png"
          : file.type === "image/jpeg"
            ? "jpg"
            : "webp";
      const path = `gcash/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage
        .from("venue-assets")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("venue-assets").getPublicUrl(path);
      update("gcash_qr_url", data.publicUrl);
      clearFieldError("gcash_qr_url");
      messageFor("payments", { message: "QR uploaded. Save Payments to publish it." });
    } catch {
      messageFor("payments", { error: "We couldn’t upload the QR. Try again or paste a direct https:// image URL." });
    } finally {
      setUploading(false);
    }
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editableSection || pending || uploading) return;
    const invalid = Array.from(event.currentTarget.elements).find((field) =>
      (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)
      && field.closest<HTMLElement>("[data-settings-section]")?.dataset.settingsSection === section
      && field.willValidate && !field.validity.valid,
    ) as HTMLInputElement | HTMLTextAreaElement | undefined;
    if (invalid) {
      const field = activeFields.find((key) => key === invalid.name);
      if (field) setFieldErrors((old) => ({ ...old, [field]: invalid.validationMessage }));
      invalid.reportValidity();
      return;
    }
    if (!changed.length) return;
    const target = editableSection;
    messageFor(target, {});
    startTransition(async () => {
      try {
        const changes = Object.fromEntries(changed.map((key) => [key, venue[key]]));
        const previous = Object.fromEntries(changed.map((key) => [key, saved[key]]));
        const result = await saveVenueSection(target, changes, previous);
        if (result.error) {
          const { field, error } = result;
          if (field) setFieldErrors((old) => ({ ...old, [field]: error }));
          else messageFor(target, { error: result.error });
          return;
        }
        setSaved((old) => ({ ...old, ...result.saved }));
        setVenue((old) => ({ ...old, ...result.saved }));
        for (const key of changed) clearFieldError(key);
        messageFor(target, { message: "Changes saved." });
        showToast("Changes saved.");
      } catch {
        messageFor(target, { error: "These changes couldn’t be saved. Try again." });
      }
    });
  }
  function numericField(
    key: Extract<IndividualSettingKey, VenueSectionField>,
    options: SettingFieldOptions,
  ) {
    return <TypedSettingField
      {...options}
      name={key}
      value={venue[key]}
      error={fieldErrors[key]}
      disabled={pending}
      onDraftChange={(error) => setFieldErrors((old) => ({ ...old, [key]: error }))}
      onChange={(value) => { if (value !== null) update(key, value); }}
    />;
  }
  function inlineFieldError(key: VenueSectionField) {
    return fieldErrors[key] && <small id={`setting-${key}-error`} className="settings-field-error" role="alert">{fieldErrors[key]}</small>;
  }
  const textField = (
    key:
      | "name"
      | "tagline"
      | "address"
      | "city"
      | "phone"
      | "email"
      | "facebook_url"
      | "gcash_name"
      | "gcash_number"
      | "gcash_qr_url",
    label: string,
    placeholder = "",
    type = "text",
  ) => (
    <label className="field">
      <span>{label}</span>
      <input
        name={key}
        type={type}
        value={venue[key]}
        onChange={(e) => { clearFieldError(key); update(key, e.target.value); }}
        disabled={pending}
        aria-invalid={fieldErrors[key] ? true : undefined}
        aria-describedby={fieldErrors[key] ? `setting-${key}-error` : undefined}
        placeholder={placeholder}
        maxLength={
          key === "address"
            ? 300
            : key === "gcash_qr_url" || key === "facebook_url"
              ? 2000
              : 180
        }
      />
      {inlineFieldError(key)}
    </label>
  );
  return (
    <>
      <WorkspacePageHeading title="Venue settings" actions={<>
          <a className="console-button" href={section === "membership" ? "/membership" : "/"} target="_blank" rel="noreferrer">
            {section === "membership" ? "View membership page" : "View website"} <ArrowUpRight size={15} />
          </a>
      </>} />
      {otherDrafts.length > 0 && <div className="settings-status-bar" role="status">
        <span className="settings-unsaved">
          Unsaved elsewhere · {otherDrafts.map(({ label }) => label).join(", ")}
        </span>
      </div>}
      <div className="venue-settings-workspace">
      <select className="settings-section-picker" aria-label="Venue settings section" value={section}
        onChange={event => selectSection(event.target.value as SettingsSection)}>
        {availableSections.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
      </select>
      <WorkspaceTabs id="settings" label="Venue settings sections" items={availableSections} value={section} onChange={selectSection} adaptive />
      <div className="venue-settings-layout">
        <div className="venue-settings-main">
        <div id="settings-panel-courts" role="tabpanel" aria-labelledby="settings-tab-courts" hidden={section !== "courts"} tabIndex={0}>
        <CourtManager initial={initial.courts ?? defaultCourts} ready={courtsReady}
          onChange={(courts) => setVenue((old) => ({ ...old, courts }))} />
        </div>
        {membership && <section id="settings-panel-membership" role="tabpanel" aria-labelledby="settings-tab-membership" hidden={section !== "membership"} tabIndex={0}>
          <WorkspaceTabs id="membership-plan" label="Membership plans" value={membershipPlan} onChange={setMembershipPlan}
            items={membership.map(({ id }) => ({ id, label: membershipPlanLabels[id] }))} />
          {membership.map((plan) => <div key={plan.id} id={`membership-plan-panel-${plan.id}`} role="tabpanel"
            aria-labelledby={`membership-plan-tab-${plan.id}`} hidden={membershipPlan !== plan.id} tabIndex={0}>
            <MembershipEditor initial={plan} />
          </div>)}
        </section>}
        {canEditMembership && <section id="settings-panel-photos" role="tabpanel" aria-labelledby="settings-tab-photos" hidden={section !== "photos"} tabIndex={0}>
          {gallery ? <ResortGalleryEditor initial={gallery} /> : <p className="notice">Resort photo settings couldn’t load. Refresh and try again.</p>}
        </section>}
        <form id="venue-settings-form" className="venue-settings-form" onSubmit={submit} noValidate hidden={!editableSection}>
          <section id="settings-panel-details" data-settings-section="details" role="tabpanel" aria-labelledby="settings-tab-details" hidden={section !== "details"} tabIndex={0} className="console-panel settings-card">
            <header className="settings-card-heading"><span className="settings-card-icon"><Building2 size={20} /></span><div><h2>Venue details</h2></div></header>
          <div className="settings-card-body">
          <div className="field-grid settings-details-grid">
          {textField("name", "Venue name")}
          {textField("tagline", "A short introduction")}
          {textField(
            "address",
            "Street address",
            "Add your venue address later",
          )}
          </div>
          <div className="field-grid">
            {textField("city", "City / municipality", "Add your city later")}
            {textField(
              "phone",
              "Contact number",
              "Your venue mobile number",
              "tel",
            )}
            {textField(
              "email",
              "Contact email",
              "hello@yourvenue.com",
              "email",
            )}
            {textField(
              "facebook_url",
              "Facebook page",
              "https://facebook.com/yourpage",
              "url",
            )}
          </div>
          </div>
          </section>
          <section id="settings-panel-equipment" data-settings-section="equipment" role="tabpanel" aria-labelledby="settings-tab-equipment" hidden={section !== "equipment"} tabIndex={0} className="console-panel settings-card">
            <header className="settings-card-heading"><span className="settings-card-icon"><Package size={20} /></span><div><h2>Rentals & booking limits</h2></div></header>
          <div className="settings-card-body">
          <div className="field-grid">
            {numericField("equipment_rental_price", {
              label: "Equipment rental package (PHP)",
              min: 0,
              max: 100000,
              hint: `${equipmentPackageLabel(venue.equipment_ball_count)} per set.`,
            })}
            <label className="checkbox-label"><input type="checkbox" checked={Boolean(venue.equipment_rental_hourly)} onChange={event => update("equipment_rental_hourly", event.target.checked)} /> Charge equipment rental per hour</label>
            {numericField("equipment_ball_count", {
              label: "Balls per rental paddle",
              kind: "integer",
              min: 1,
              max: 20,
            })}
            {numericField("private_court_capacity", {
              label: "Default private-booking player limit",
              kind: "integer",
              min: 1,
              max: 100,
            })}
            {numericField("hold_minutes", {
              label: "Unpaid hold duration (minutes)",
              kind: "integer",
              min: 15,
              max: 120,
            })}
          </div>
          </div>
          </section>
          <section id="settings-panel-payments" data-settings-section="payments" role="tabpanel" aria-labelledby="settings-tab-payments" hidden={section !== "payments"} tabIndex={0} className="console-panel settings-card">
            <header className="settings-card-heading"><span className="settings-card-icon"><QrCode size={20} /></span><div><h2>GCash payments</h2></div></header>
          <div className="settings-card-body">
          <p className="small-print">
            Upload your GCash QR. Staff must verify incoming payments before confirming bookings.
          </p>
          <div className="field-grid">
            {textField(
              "gcash_name",
              "GCash account name",
              "Name customers should verify",
            )}
            {textField(
              "gcash_number",
              "GCash mobile number (optional)",
              "09XXXXXXXXX",
              "tel",
            )}
          </div>
          {textField(
            "gcash_qr_url",
            "QR image URL",
            "https://… (a direct PNG, JPEG, or WebP link)",
            "url",
          )}
          <label className="field">
            <span>Or upload your QR image</span>
            <div className="settings-qr-upload">
              <Upload size={20} />
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={upload}
                disabled={uploading || pending}
                style={{ padding: 0, border: 0, minHeight: 0 }}
              />
            </div>
            <small>
              {uploading
                ? "Uploading…"
                : "PNG, JPEG, or WebP · up to 2 MB. Save your settings after uploading."}
            </small>
          </label>
          {venue.gcash_qr_url && (
            <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
              <img
                src={venue.gcash_qr_url}
                alt="GCash QR preview"
                style={{
                  width: 130,
                  height: 130,
                  objectFit: "contain",
                  background: "white",
                  border: "1px solid var(--line)",
                  borderRadius: 7,
                }}
              />
              <p className="small-print">
                Check that the QR opens the right GCash account before enabling
                bookings.
              </p>
            </div>
          )}
          </div>
          </section>
          <section id="settings-panel-policy" data-settings-section="policy" role="tabpanel" aria-labelledby="settings-tab-policy" hidden={section !== "policy"} tabIndex={0} className="console-panel settings-card">
            <header className="settings-card-heading"><span className="settings-card-icon"><ShieldCheck size={20} /></span><div><h2>Booking rules</h2></div></header>
          <div className="settings-card-body">
          <label className="field">
            <span>Cancellation & refund policy</span>
            <textarea
              name="cancellation_policy"
              value={venue.cancellation_policy}
              onChange={(e) => { clearFieldError("cancellation_policy"); update("cancellation_policy", e.target.value); }}
              disabled={pending}
              aria-invalid={fieldErrors.cancellation_policy ? true : undefined}
              aria-describedby={fieldErrors.cancellation_policy ? "setting-cancellation_policy-error" : undefined}
              minLength={10}
              maxLength={2000}
              required
            />
            {inlineFieldError("cancellation_policy")}
            <small>
              Explain cancellations, rescheduling, and refunds. Refunds are
              handled manually through GCash.
            </small>
          </label>
          <label className="toggle-field">
            <input
              type="checkbox"
              name="booking_enabled"
              checked={venue.booking_enabled}
              onChange={(e) => { clearFieldError("booking_enabled"); update("booking_enabled", e.target.checked); }}
              disabled={pending}
              aria-invalid={fieldErrors.booking_enabled ? true : undefined}
              aria-describedby={fieldErrors.booking_enabled ? "setting-booking_enabled-error" : undefined}
            />
            <span>
              <strong>Open online reservations</strong>
              <small>
                Enable after setting your rate, opening hours, GCash name, and
                QR. Turning this off stops new reservations. Existing bookings
                remain accessible.
              </small>
            </span>
          </label>
          {inlineFieldError("booking_enabled")}
          </div>
          </section>
          {currentFeedback && currentFeedback.error && (
            <div className="error-message" role="alert">
              {currentFeedback.error}
            </div>
          )}
          {currentFeedback && currentFeedback.message && (
            <div className="success-message" role="status">
              {currentFeedback.message}
            </div>
          )}
          <div className="settings-save workspace-save-bar" data-dirty={hasDraft || undefined}>
            <span role="status" className="settings-save-state">{pending ? "Saving changes" : hasDraft ? "Unsaved changes" : "Section saved"}</span>
            <button
              className="console-button primary"
              type="submit"
              disabled={pending || uploading || !hasDraft}
            >
              <Save size={16} />
              {pending ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
        <section id="settings-panel-schedule" role="tabpanel" aria-labelledby="settings-tab-schedule" hidden={section !== "schedule"} tabIndex={0} className="venue-schedule-section">
          <ScheduleEditor initial={initial} />
        </section>
        </div>
        <details className="console-panel settings-readiness workspace-disclosure" hidden={section === "membership" || section === "photos"}>
          <summary>Booking setup <span className={`status-pill ${canBook(publishedVenue) ? "status-ok" : "status-pending"}`}>{canBook(publishedVenue) ? "Ready" : "Needs attention"}</span></summary>
          <ul style={{ listStyle: "none", padding: 0 }}>
            {[
              [
                "Court hours & session rates",
                publishedVenue.schedule_config
                  ? publishedVenue.schedule_config.weekly.length > 0 ||
                    publishedVenue.schedule_config.overrides.some(
                      (p) => p.blocks.length > 0,
                    )
                  : Boolean(
                      publishedVenue.hourly_rate &&
                        publishedVenue.evening_hourly_rate &&
                        publishedVenue.opening_hour !== null &&
                        publishedVenue.closing_hour !== null,
                    ),
              ],
              ["GCash account name", Boolean(publishedVenue.gcash_name)],
              ["GCash QR image", Boolean(publishedVenue.gcash_qr_url)],
              ["Venue address", Boolean(publishedVenue.address)],
              ["Contact details", Boolean(publishedVenue.phone || publishedVenue.email)],
            ].map(([label, done], index) => (
              <li
                key={String(label)}
                className={done ? "checklist-done" : ""}
              >
                <Check
                  size={16}
                />
                {label}
                {!done && <button type="button" className="text-link" aria-label={`Set up ${label}`}
                  onClick={() => selectSection(index === 0 ? "schedule" : index < 3 ? "payments" : "details")}>
                  Set up
                </button>}
              </li>
            ))}
          </ul>
          <div
            className={`notice ${canBook(publishedVenue) ? "" : "notice-warning"}`}
            style={{ marginTop: 20 }}
          >
            <span>
              {canBook(publishedVenue)
                ? "Online reservations are open."
                : "Complete the required details and enable online reservations in Booking rules."}
            </span>
          </div>
          {!canBook(publishedVenue) && <button type="button" onClick={() => selectSection("policy")} className="console-button settings-schedule-link">Booking rules <ArrowUpRight size={16} /></button>}
        </details>
      </div>
      </div>
    </>
  );
}
