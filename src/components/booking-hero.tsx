import Link from "next/link";
import { ArrowUpRight, CalendarDays, Palmtree } from "lucide-react";
import { playerBookingsPath } from "@/lib/player";
import styles from "./booking-hero.module.css";

type BookingHeroProps = {
  kind: "resort" | "court" | "open-play";
  signedIn?: boolean;
};

export function BookingHero({ kind, signedIn }: BookingHeroProps) {
  const resort = kind === "resort";
  return (
    <header className={styles.hero} data-kind={kind}>
      <div className={styles.copy}>
        <h1>
          {resort ? <>Book the <em>resort</em></> : kind === "open-play"
            ? <>Join <em>open play</em></> : <>Book a <em>court</em></>}
        </h1>
        {signedIn !== undefined && (
          <nav aria-label={resort ? "Resort booking links" : "Court booking links"}>
            {signedIn ? (
              <Link href={resort ? "/resort/reservations" : playerBookingsPath}>
                <CalendarDays size={17} aria-hidden="true" /> {resort ? "My stays" : "My bookings"}
              </Link>
            ) : !resort && (
              <Link href="/court-rules">Court rules <ArrowUpRight size={16} aria-hidden="true" /></Link>
            )}
            {resort ? (
              <Link href="/book">Book a court <ArrowUpRight size={17} aria-hidden="true" /></Link>
            ) : (
              <Link href="/resort">Book the resort <Palmtree size={16} aria-hidden="true" /></Link>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
