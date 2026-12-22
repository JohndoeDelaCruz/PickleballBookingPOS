import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Suspense } from "react";
import { getSession } from "@/lib/data";
import { isValidDate, money } from "@/lib/booking";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortReservation } from "@/components/resort-reservation";
import { ResortAdminBooking, ResortPackageEditor, ResortSettingsEditor } from "@/components/resort-admin";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { DashboardLink } from "@/components/dashboard-link";
import { WorkspaceSkeleton } from "@/components/workspace-skeleton";
import { resortPackageTime, resortStatusLabels, type ResortBooking, type ResortStatus } from "@/lib/resort";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "Resort management" };

const statuses = ["awaiting_verification", "confirmed", "awaiting_payment", "cancelled", "no_show", "expired"] as const;
const listPath = "/admin/resort";

function listHref(status?: ResortStatus, search?: string) {
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (search) query.set("q", search);
  return query.size > 0 ? `${listPath}?${query}` : listPath;
}

export default async function AdminResortPage({ searchParams }: {
  searchParams: Promise<{ view?: string; status?: string; q?: string; date?: string }>;
}) {
  const [{ staff, role }, params] = await Promise.all([getSession(), searchParams]);
  if (!staff) return null;
  const manager = role === "owner" || role === "manager";
  const settingsView = params.view === "settings" && manager;
  const newView = params.view === "new";
  const status = statuses.find((value) => value === params.status);
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const date = isValidDate(params.date) ? params.date : undefined;
  return <div className={styles.stack}>
    <WorkspacePageHeading title={settingsView ? "Resort packages" : newView ? "New resort stay" : "Resort stays"} actions={
      settingsView ? undefined : newView
        ? <DashboardLink href={listPath} className="console-button" prefetchOnIntent={false}>All stays</DashboardLink>
        : <>
          <Link className="console-button secondary" href="/resort">View booking page</Link>
          <DashboardLink className="console-button primary" href={`${listPath}?view=new`} prefetchOnIntent={false}>
            <Plus size={16} aria-hidden="true" /> Add resort stay
          </DashboardLink>
        </>
    } />
    <Suspense key={settingsView ? "settings" : newView ? "new" : `${status ?? ""}:${search}`}
      fallback={<WorkspaceSkeleton view="resort" heading={false} />}>
      {settingsView ? <ResortSettings /> : newView ? <NewResortStay date={date} />
        : <ResortBookings manager={manager} status={status} search={search} />}
    </Suspense>
  </div>;
}

async function ResortSettings() {
  const [settings, packages] = await Promise.all([getResortSettings(), getResortPackages(true)]);
  if (!settings || !packages) return <div className="notice" role="status">Resort packages couldn’t load. Try refreshing the page.</div>;
  return <div className={styles.adminPackages}>
    <details>
      <summary>
        <span>Booking and guest court rates</span>
        <small>{settings.booking_enabled ? "Bookings open" : "Bookings closed"}</small>
      </summary>
      <ResortSettingsEditor key={settings.revision} settings={settings} />
    </details>
    {packages.map((pkg) => <details key={pkg.id}>
      <summary>
        <span>{pkg.name}<small>{resortPackageTime(pkg)} · Up to {pkg.max_guests} guests</small></span>
        <strong>{pkg.active ? money(pkg.price_cents / 100) : "Inactive"}</strong>
      </summary>
      <ResortPackageEditor key={pkg.revision} pkg={pkg} />
    </details>)}
    <details>
      <summary><span>Add a package</span></summary>
      <ResortPackageEditor />
    </details>
  </div>;
}

async function NewResortStay({ date }: { date?: string }) {
  const packages = await getResortPackages();
  if (!packages) return <div className="notice" role="status">Resort packages couldn’t load. Try refreshing the page.</div>;
  return <ResortReservation packages={packages} enabled signedIn userName="" initial={{ date }} staff />;
}

const pageSize = 100;

async function readReservations(status: ResortStatus | undefined, search: string): Promise<ResortBooking[] | null> {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  function latest() {
    const query = db.from("resort_bookings").select("*").order("start_at", { ascending: false }).order("id").limit(pageSize);
    return status ? query.eq("status", status) : query;
  }
  if (!search) {
    const { data, error } = await latest();
    return error ? null : data as ResortBooking[];
  }

  const pattern = search.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
  const [byName, byReference] = await Promise.all([
    latest().regexIMatch("customer_name", pattern),
    latest().regexIMatch("reference", pattern),
  ]);
  if (byName.error || byReference.error) return null;
  const unique = new Map<string, ResortBooking>();
  for (const row of [...byName.data, ...byReference.data] as ResortBooking[]) unique.set(row.id, row);
  return [...unique.values()]
    .sort((a, b) => b.start_at.localeCompare(a.start_at) || a.id.localeCompare(b.id))
    .slice(0, pageSize);
}

async function ResortBookings({ manager, status, search }: { manager: boolean; status?: ResortStatus; search: string }) {
  const reservations = await readReservations(status, search);
  return <>
    <Form action={listPath} prefetch={false} className={styles.reservationSearch} role="search" aria-label="Search resort stays">
      {status && <input type="hidden" name="status" value={status} />}
      <label className="inline-search">
        <Search size={17} aria-hidden="true" />
        <input type="search" name="q" aria-label="Guest name or booking reference" maxLength={100}
          placeholder="Guest name or booking reference" defaultValue={search} />
      </label>
      <button className="console-button" type="submit">Search</button>
      {search && <DashboardLink className="console-button" href={listHref(status)} prefetchOnIntent={false}>Clear search</DashboardLink>}
    </Form>
    <nav className="workspace-badge-filters" aria-label="Filter resort stays">
      {[undefined, ...statuses].map((filter) => (
        <DashboardLink href={listHref(filter, search)} key={filter ?? "all"} prefetchOnIntent={false}
          aria-current={status === filter ? "page" : undefined}>
          {filter === "awaiting_verification" ? "GCash review" : filter ? resortStatusLabels[filter] : "All"}
        </DashboardLink>
      ))}
    </nav>
    {!reservations ? <div className="notice" role="status">Resort stays couldn’t load. Try refreshing the page.</div>
      : reservations.length ? <div className={styles.list}>{reservations.map((booking) => (
        <ResortAdminBooking key={`${booking.id}-${booking.status}-${booking.paid_cents}`} booking={booking} manager={manager} />
      ))}</div> : <div className={styles.card}>{search ? "No stays match your search." : "No resort stays in this view."}</div>}
  </>;
}
