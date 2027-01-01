import Link from "next/link";
import { ArrowUpRight, CalendarDays, Palmtree } from "lucide-react";
import { playerBookingsPath } from "@/lib/player";
import booking from "./booking-layout.module.css";
import styles from "./booking-calendar.module.css";

export function CourtBanner({ openPlay, signedIn }: { openPlay: boolean; signedIn: boolean }) {
  return (
    <header className={`${booking.banner} ${styles.banner}`}>
      <h1>{openPlay ? <>Join <em>open play</em></> : <>Book a <em>court</em></>}</h1>
      <div className={booking.actions}>
        {signedIn ? (
          <Link href={playerBookingsPath}><CalendarDays size={16} aria-hidden="true" /> My bookings</Link>
        ) : (
          <Link href="/court-rules">Court rules <ArrowUpRight size={16} aria-hidden="true" /></Link>
        )}
        <Link href="/resort">Book the resort <Palmtree size={16} aria-hidden="true" /></Link>
      </div>
    </header>
  );
}
