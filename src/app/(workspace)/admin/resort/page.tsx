import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/data";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortReservation } from "@/components/resort-reservation";
import { ResortAdminBooking, ResortPackageEditor, ResortSettingsEditor } from "@/components/resort-admin";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import type { ResortBooking } from "@/lib/resort";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "Resort management" };
export default async function AdminResortPage({ searchParams }: { searchParams: Promise<{ view?: string; status?: string }> }) {
  const [{ staff, role }, params] = await Promise.all([getSession(), searchParams]);
  if (!staff) return null;
  const manager = role === "owner" || role === "manager";
  const settingsView = params.view === "settings" && manager;
  const newView = params.view === "new";
  const [settings, packages] = await Promise.all([getResortSettings(), getResortPackages(manager)]);
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  let query = db.from("resort_bookings").select("*").order("start_at", { ascending: false }).limit(100);
  if (["awaiting_payment", "awaiting_verification", "confirmed", "cancelled", "expired", "no_show"].includes(params.status ?? "")) query = query.eq("status", params.status);
  const { data, error } = settingsView || newView ? { data: [], error: null } : await query;
  return <div className={styles.stack}>
    <WorkspacePageHeading title="Resort management" actions={<Link className="console-button secondary" href="/resort">View booking page</Link>} />
    <nav className={styles.tabbar} aria-label="Resort management"><Link href="/admin/resort" aria-current={!settingsView && !newView ? "page" : undefined}>Reservations</Link><Link href="/admin/resort?view=new" aria-current={newView ? "page" : undefined}>New reservation</Link>{manager && <Link href="/admin/resort?view=settings" aria-current={settingsView ? "page" : undefined}>Packages &amp; settings</Link>}</nav>
    {settings === null || packages === null ? <div className="notice">Resort management is unavailable. Apply the resort reservations migration first.</div> : settingsView ? <div className={styles.stack}>
      <ResortSettingsEditor key={settings.revision} settings={settings} />
      <div className={styles.layout}>{packages.map(p => <ResortPackageEditor key={`${p.id}-${p.revision}`} pkg={p} />)}<ResortPackageEditor /></div>
    </div> : newView ? <ResortReservation packages={packages.filter(p => p.active)} enabled signedIn userName="" initial={{}} staff /> : <>
      <div className={styles.actions}>{["all","awaiting_verification","confirmed","awaiting_payment","cancelled","no_show"].map(status => <Link className="console-button" href={status === "all" ? "/admin/resort" : `/admin/resort?status=${status}`} key={status}>{status === "all" ? "All" : status.replaceAll("_", " ")}</Link>)}</div>
      {error ? <p>Couldn’t load resort reservations.</p> : <div className={styles.list}>{(data as ResortBooking[]).map(r => <ResortAdminBooking key={`${r.id}-${r.status}-${r.paid_cents}`} booking={r} manager={manager} />)}{!data?.length && <div className={styles.card}>No resort reservations in this view.</div>}</div>}
    </>}
  </div>;
}
