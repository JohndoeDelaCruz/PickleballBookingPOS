import type { Metadata } from "next";
import { Users } from "lucide-react";
import { getResortPackages, getResortSettings } from "@/lib/resort-data";
import { getResortGallery } from "@/lib/resort-gallery-data";
import { defaultResortPhotos } from "@/lib/resort-gallery";
import { getSession, getVenueName } from "@/lib/data";
import { ResortReservation, type ResortBookingSelection } from "@/components/resort-reservation";
import { ResortPhotos } from "@/components/resort-photos";
import layout from "@/components/player-page.module.css";
import { BookingHero } from "@/components/booking-hero";
import styles from "@/components/resort-booking.module.css";

export const metadata: Metadata = { title: "Reserve the resort" };

export default async function ResortPage({ searchParams }: { searchParams: Promise<ResortBookingSelection> }) {
  const [packages, settings, { user }, name, initial, gallery] = await Promise.all([
    getResortPackages(), getResortSettings(), getSession(), getVenueName(), searchParams, getResortGallery(),
  ]);
  const capacity = Math.max(0, ...(packages ?? []).map((item) => item.max_guests));

  return (
    <main id="main" className={`${layout.page} ${styles.page} player-dashboard`} data-resort-booking>
      <BookingHero kind="resort" signedIn={Boolean(user)} />
      <div className={styles.toolbar}>
        {capacity > 0 && <span><Users size={17} aria-hidden="true" /> Up to {capacity} guests</span>}
        <ResortPhotos venueName={name} photos={gallery?.photos ?? defaultResortPhotos} />
      </div>
      {packages === null || settings === null
        ? <p className={styles.unavailable}>Resort reservations are being prepared. Please check again soon.</p>
        : <ResortReservation packages={packages} enabled={settings.booking_enabled} signedIn={Boolean(user)} userName={user?.user_metadata?.full_name ?? ""} initial={initial} />}
    </main>
  );
}
