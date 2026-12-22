import type { Metadata } from "next";
import Link from "next/link";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { getSession, getVenueName } from "@/lib/data";
import { ResortReservation } from "@/components/resort-reservation";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "Reserve the resort" };

export default async function ResortPage({ searchParams }: { searchParams: Promise<{ package?: string; date?: string; guests?: string; hours?: string; gas?: string }> }) {
  const [packages, settings, { user }, name, initial] = await Promise.all([getResortPackages(), getResortSettings(), getSession(), getVenueName(), searchParams]);
  return <main id="main" className={styles.page}>
    <header className={styles.heading}><h1>Reserve the resort</h1><p>Day tours and overnight stays at {name}. Choose the package, date and guest count for your private getaway.</p></header>
    <div className={styles.actions} style={{ marginBottom: 18 }}><Link href="/book" className="button button-outline">Book pickleball</Link>{user && <Link href="/resort/reservations" className="button button-outline">My resort reservations</Link>}</div>
    {packages === null || settings === null ? <div className={styles.card}>Resort reservations are being prepared. Please check again soon.</div> : <ResortReservation packages={packages} enabled={settings.booking_enabled} signedIn={Boolean(user)} userName={user?.user_metadata?.full_name ?? ""} initial={initial} />}
  </main>;
}
