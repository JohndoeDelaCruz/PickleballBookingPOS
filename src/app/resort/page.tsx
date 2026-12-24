import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Users } from "lucide-react";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { getResortGallery } from "@/lib/resort-gallery-data";
import { defaultResortPhotos } from "@/lib/resort-gallery";
import { getSession, getVenueName } from "@/lib/data";
import { ResortReservation, type ResortBookingSelection } from "@/components/resort-reservation";
import { ResortPhotos } from "@/components/resort-photos";
import styles from "@/components/resort-booking.module.css";

export const metadata: Metadata = { title: "Reserve the resort" };

export default async function ResortPage({ searchParams }: { searchParams: Promise<ResortBookingSelection> }) {
  const [packages, settings, { user }, name, initial, gallery] = await Promise.all([
    getResortPackages(), getResortSettings(), getSession(), getVenueName(), searchParams, getResortGallery(),
  ]);
  const capacity = Math.max(0, ...(packages ?? []).map((item) => item.max_guests));

  return (
    <main id="main" className={styles.page} data-resort-booking>
      <nav className={styles.pageActions} data-guest={!user || undefined} aria-label="Resort booking links">
        <Link href="/book">Book pickleball <ArrowUpRight size={16} aria-hidden="true" /></Link>
        {user && <Link href="/resort/reservations"><CalendarDays size={17} aria-hidden="true" /> My resort reservations</Link>}
      </nav>
      <header className={styles.hero}>
        <Image src="/images/casa-poolside.webp" alt="" fill sizes="(max-width: 1200px) 100vw, 1200px" preload />
        <div className={styles.heroContent}>
          <div>
            <h1>Reserve the resort</h1>
            <p>Private day tours and overnight stays at {name}.</p>
            {capacity > 0 && <p className={styles.capacity}><Users size={17} aria-hidden="true" /> Up to {capacity} guests</p>}
          </div>
          <ResortPhotos venueName={name} photos={gallery?.photos ?? defaultResortPhotos} />
        </div>
      </header>
      {packages === null || settings === null
        ? <p className={styles.unavailable}>Resort reservations are being prepared. Please check again soon.</p>
        : <ResortReservation packages={packages} enabled={settings.booking_enabled} signedIn={Boolean(user)} userName={user?.user_metadata?.full_name ?? ""} initial={initial} />}
    </main>
  );
}
