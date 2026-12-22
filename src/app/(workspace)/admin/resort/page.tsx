import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/data";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortReservation } from "@/components/resort-reservation";
import { ResortAdminBooking, ResortPackageEditor, ResortSettingsEditor } from "@/components/resort-admin";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { DashboardLink } from "@/components/dashboard-link";
import { WorkspaceSkeleton } from "@/components/workspace-skeleton";
import { resortPackageTime, resortStatusLabels, type ResortBooking } from "@/lib/resort";
import { addDays, isValidDate, localDate, money } from "@/lib/booking";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "Resort management" };
export default async function AdminResortPage({ searchParams }: { searchParams: Promise<{ view?: string; status?: string; date?: string }> }) {
  const [{ staff, role }, params] = await Promise.all([getSession(), searchParams]);
  if (!staff) return null;
  const manager = role === "owner" || role === "manager";
  const settingsView = params.view === "settings" && manager;
  const newView = params.view === "new";
  const today = localDate();
  const date = isValidDate(params.date) && params.date >= today && params.date <= addDays(today, 30) ? params.date : undefined;
  return <div className={styles.stack}>
    <WorkspacePageHeading title={settingsView ? "Resort packages & settings" : newView ? "Add resort stay" : "Resort reservations"}
      actions={newView || settingsView ? undefined : <Link className="console-button primary" href="/admin/resort?view=new">Add resort stay</Link>} />
    <nav className={styles.tabbar} aria-label="Resort management">
      <DashboardLink href="/admin/resort" aria-current={!settingsView && !newView ? "page" : undefined} prefetchOnIntent={false}>Reservations</DashboardLink>
      <DashboardLink href="/admin/resort?view=new" aria-current={newView ? "page" : undefined} prefetchOnIntent={false}>New reservation</DashboardLink>
      {manager && <DashboardLink href="/admin/resort?view=settings" aria-current={settingsView ? "page" : undefined}>Packages &amp; settings</DashboardLink>}
    </nav>
    <Suspense key={`${settingsView}:${newView}:${params.status ?? ""}:${date ?? ""}`} fallback={<WorkspaceSkeleton view="resort" heading={false} />}>
      <ResortContent manager={manager} settingsView={settingsView} newView={newView} status={params.status} date={date} />
    </Suspense>
  </div>;
}

async function readReservations(status?: string) {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  let query = db.from("resort_bookings").select("*").order("start_at", { ascending: false }).limit(100);
  if (["awaiting_payment", "awaiting_verification", "confirmed", "cancelled", "expired", "no_show"].includes(status ?? "")) query = query.eq("status", status);
  return query;
}

async function ResortContent({ manager, settingsView, newView, status, date }: {
  manager: boolean; settingsView: boolean; newView: boolean; status?: string; date?: string;
}) {
  const [settings, packages, { data, error }] = await Promise.all([
    getResortSettings(), getResortPackages(manager), settingsView || newView ? { data: [], error: null } : readReservations(status),
  ]);
  return settings === null || packages === null ? <div className="notice">Resort management is unavailable. Apply the resort reservations migration first.</div> : settingsView ? <div className={styles.stack}>
      <ResortSettingsEditor key={settings.revision} settings={settings} />
      <section className={styles.adminPackages} aria-label="Resort packages">
        <h2>Packages</h2>
        {packages.map(p => <details key={`${p.id}-${p.revision}`}>
          <summary><span><strong>{p.name}</strong><small>{resortPackageTime(p)} · Up to {p.max_guests} guests</small></span>
            <span>{p.active ? money(p.price_cents / 100) : "Inactive"}</span></summary>
          <ResortPackageEditor pkg={p} />
        </details>)}
        <details><summary><strong>Add a package</strong></summary><ResortPackageEditor /></details>
      </section>
    </div> : newView ? <ResortReservation packages={packages.filter(p => p.active)} enabled signedIn userName="" initial={{ date }} staff /> : <>
      <nav className={styles.reservationFilters} aria-label="Filter reservations">
        {(["all", "awaiting_verification", "confirmed", "awaiting_payment", "cancelled", "no_show", "expired"] as const).map(filter =>
          <DashboardLink href={filter === "all" ? "/admin/resort" : `/admin/resort?status=${filter}`} key={filter}
            prefetchOnIntent={false} aria-current={(status ?? "all") === filter ? "page" : undefined}>
            {filter === "all" ? "All stays" : resortStatusLabels[filter]}
          </DashboardLink>)}
      </nav>
      {error ? <p>Couldn’t load resort reservations.</p> : <div className={styles.list}>{(data as ResortBooking[]).map(r => <ResortAdminBooking key={`${r.id}-${r.status}-${r.paid_cents}`} booking={r} manager={manager} />)}{!data?.length && <div className={styles.card}>No resort reservations in this view.</div>}</div>}
    </>;
}
