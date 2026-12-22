import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/data";
import { getMyResortReservations } from "@/lib/resort-data";
import { resortStatusLabels, resortStayTime } from "@/lib/resort";
import { money } from "@/lib/booking";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "My resort reservations", robots: { index: false, follow: false } };
export default async function ResortReservationsPage() {
  const { user } = await getSession();
  if (!user) redirect("/login?next=/resort/reservations");
  const reservations = await getMyResortReservations(user.id);
  return <main id="main" className={styles.page}>
    <header className={styles.heading}><h1>My resort reservations</h1></header>
    <div className={styles.actions} style={{ marginBottom: 18 }}><Link href="/resort" className="button button-lime">Reserve the resort</Link><Link href="/my-bookings/all" className="button button-outline">Court bookings</Link></div>
    <div className={styles.list}>{reservations?.map(r => <Link key={r.id} href={`/resort/reservations/${r.id}`} className={styles.booking}>
      <div className={styles.row}><div><strong>{r.package_name}</strong><p>{resortStayTime(r)}</p><small>{r.reference} · {r.guest_count} guests</small></div><span className={styles.status} data-status={r.status}>{resortStatusLabels[r.status]}</span></div>
      <b>{money(r.total_cents / 100)}</b>
    </Link>)}{reservations === null ? <p>Couldn’t load resort reservations. Refresh and try again.</p> : reservations.length === 0 && <p>No resort reservations to show.</p>}</div>
  </main>;
}
