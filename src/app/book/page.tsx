import type { Metadata } from "next";
import Link from "next/link";
import { getSession, getVenue } from "@/lib/data";
import { BookingCalendar } from "@/components/booking-calendar";
import layout from "@/components/player-page.module.css";
import styles from "@/components/booking-calendar.module.css";
import booking from "@/components/booking-layout.module.css";

export const metadata: Metadata = { title: "Reserve a court" };

function readInteger(value: unknown) {
  return typeof value === "string" && /^\d+$/.test(value) ? Number(value) : undefined;
}

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{
    court?: string;
    date?: string;
    play?: string;
    session?: string;
    start?: string;
    duration?: string;
    players?: string;
    equipment?: string;
    payment?: string;
    review?: string;
  }>;
}) {
  const [{ venue, ready, openPlayReady }, { user, staff }, params] = await Promise.all(
    [getVenue(), getSession(), searchParams],
  );
  return (
    <main id="main" className={`${layout.page} ${styles.page} ${booking.surface} player-dashboard`} data-court-booking>
      {!ready && (
        <div className="reservation-preview-note">
          <span>
            Preview calendar · Sample courts and rates. Live reservations will
            open after the venue is configured.
          </span>
          <Link href="/demo">Explore the interactive client demo ↗</Link>
        </div>
      )}
      <BookingCalendar
        venue={venue}
        ready={ready}
        openPlayReady={openPlayReady}
        initialOpenPlay={params.play === "open"}
        signedIn={Boolean(user)}
        syncPlayerMode={Boolean(user) && !staff}
        userName={user?.user_metadata?.full_name || ""}
        initialDate={params.date}
        initialSession={readInteger(params.session)}
        initialCourt={readInteger(params.court)}
        initialHour={readInteger(params.start)}
        initialDuration={readInteger(params.duration)}
        initialPlayers={readInteger(params.players)}
        initialEquipment={readInteger(params.equipment)}
        initialPayment={params.payment === "reservation_fee" ? "reservation_fee" : "full"}
        initialReview={Boolean(user) && params.review === "1"}
      />
    </main>
  );
}
