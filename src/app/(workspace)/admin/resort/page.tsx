import type { Metadata } from "next";
import Link from "next/link";
import Form from "next/form";
import { ChevronLeft, Plus, Search } from "lucide-react";
import { Suspense } from "react";
import { getSession } from "@/lib/data";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortReservation } from "@/components/resort-reservation";
import { ResortAdminBooking, ResortPackageEditor, ResortSettingsEditor } from "@/components/resort-admin";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { DashboardLink } from "@/components/dashboard-link";
import { WorkspaceSkeleton } from "@/components/workspace-skeleton";
import { TablePagination } from "@/components/table-pagination";
import { DashboardRetry } from "@/components/dashboard-retry";
import { resortPackageTime, resortStatusLabels, type ResortBooking } from "@/lib/resort";
import { addDays, isValidDate, localDate, money } from "@/lib/booking";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "Resort management" };
const filters = ["upcoming", "awaiting_verification", "all", "confirmed", "awaiting_payment", "cancelled", "no_show", "expired"] as const;
type ResortFilter = typeof filters[number];
const pageSize = 12;
const filterLabel = (filter: ResortFilter) => filter === "upcoming" ? "Upcoming stays" : filter === "all" ? "All stays" : filter === "awaiting_verification" ? "GCash review" : resortStatusLabels[filter];
function listHref(status: ResortFilter, q = "", page = 1) {
  const query = new URLSearchParams();
  if (status !== "upcoming") query.set("status", status);
  if (q) query.set("q", q);
  if (page > 1) query.set("page", String(page));
  return query.size ? `/admin/resort?${query}` : "/admin/resort";
}

export default async function AdminResortPage({ searchParams }: { searchParams: Promise<{ view?: string; status?: string; date?: string; q?: string; page?: string }> }) {
  const [{ staff, role }, params] = await Promise.all([getSession(), searchParams]);
  if (!staff) return null;
  const manager = role === "owner" || role === "manager";
  const settingsView = params.view === "settings" && manager;
  const newView = params.view === "new";
  const today = localDate();
  const date = isValidDate(params.date) && params.date >= today && params.date <= addDays(today, 30) ? params.date : undefined;
  const status = filters.find(filter => filter === params.status) ?? "upcoming";
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const rawPage = Number(params.page);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 100000 ? rawPage : 1;
  return <div className={styles.stack}>
    <WorkspacePageHeading title={settingsView ? "Resort packages" : newView ? "New resort booking" : "Resort reservations"}
      actions={newView || settingsView ? <DashboardLink href="/admin/resort" className="console-button" prefetchOnIntent={false}><ChevronLeft size={16} aria-hidden="true" /> Reservations</DashboardLink>
        : <Link className="console-button primary" href="/admin/resort?view=new"><Plus size={17} aria-hidden="true" /> New resort booking</Link>} />
    <Suspense key={`${settingsView}:${newView}:${status}:${search}:${page}:${date ?? ""}`} fallback={<WorkspaceSkeleton view="resort" heading={false} />}>
      <ResortContent manager={manager} settingsView={settingsView} newView={newView} status={status} date={date} search={search} page={page} />
    </Suspense>
  </div>;
}

async function readReservations(status: ResortFilter, search: string, page: number) {
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  let query = db.from("resort_bookings").select("*", { count: "exact" }).order("start_at", { ascending: status === "upcoming" }).order("id");
  if (status === "upcoming") query = query.gt("end_at", `${localDate()}T00:00:00`).in("status", ["confirmed", "awaiting_verification", "awaiting_payment"]);
  else if (status !== "all") query = query.eq("status", status);
  if (search) {
    // Quote the pattern for PostgREST and escape LIKE wildcards in the user's search.
    const literal = search.replace(/[\\%_*]/g, "\\$&");
    const pattern = `"%${literal.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}%"`;
    query = query.or(`customer_name.ilike.${pattern},reference.ilike.${pattern}`);
  }
  return query.range((page - 1) * pageSize, page * pageSize - 1);
}

async function ResortContent({ manager, settingsView, newView, status, date, search, page }: {
  manager: boolean; settingsView: boolean; newView: boolean; status: ResortFilter; date?: string; search: string; page: number;
}) {
  if (settingsView || newView) {
    const [settings, packages] = await Promise.all([getResortSettings(), getResortPackages(manager)]);
    if (!settings || !packages) return <div className="dashboard-feedback"><p>Resort settings couldn’t be loaded.</p><DashboardRetry label="Try again" /></div>;
    return settingsView ? <div className={styles.stack}>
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
    </div> : <ResortReservation packages={packages.filter(p => p.active)} enabled signedIn userName="" initial={{ date }} staff />;
  }
  const { data, error, count } = await readReservations(status, search, page);
  if (error) return <div className="dashboard-feedback"><p>Resort reservations couldn’t be loaded.</p><DashboardRetry label="Try again" /></div>;
  return <>
      <div className={styles.reservationToolbar}>
        <Form action="/admin/resort" className={styles.reservationSearch} key={search}>
          <input type="hidden" name="status" value="all" />
          <label className="inline-search"><Search size={17} aria-hidden="true" /><input name="q" type="search" aria-label="Find reservation by name or reference" placeholder="Guest name or booking reference" defaultValue={search} maxLength={100} /></label>
          <button type="submit" className="console-button">Search</button>
          {search && <Link className="console-button" href={listHref(status)}>Clear</Link>}
        </Form>
      </div>
      <nav className={styles.reservationFilters} aria-label="Filter reservations">
        {filters.map(filter =>
          <DashboardLink href={listHref(filter, search)} key={filter}
            prefetchOnIntent={false} aria-current={status === filter ? "page" : undefined}>
            {filterLabel(filter)}
          </DashboardLink>)}
      </nav>
      <div className={styles.list}>{(data as ResortBooking[] ?? []).map(r => <ResortAdminBooking key={`${r.id}-${r.status}-${r.paid_cents}`} booking={r} manager={manager} />)}
        {!data?.length && <div className={styles.card}>
          <h2>{search ? "No matching reservations" : page > 1 ? "No reservations on this page" : status === "upcoming" ? "No upcoming stays" : "No reservations in this view"}</h2>
          <Link className="console-button" href={search ? listHref("all") : page > 1 ? listHref(status, search) : status === "upcoming" ? "/admin/resort?view=new" : listHref("all")}>
            {search ? "Clear search" : page > 1 ? "Back to first page" : status === "upcoming" ? "New resort booking" : "View all stays"}
          </Link>
        </div>}
      </div>
      {Boolean(data?.length) && <TablePagination count={count ?? 0} page={page} pageSize={pageSize} label="Resort reservation pages" href={next => listHref(status, search, next)} />}
    </>;
}
