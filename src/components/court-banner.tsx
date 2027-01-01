import Link from "next/link";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { playerBookingsPath } from "@/lib/player";
import booking from "./booking-layout.module.css";
import { ResortPhotos } from "./resort-photos";

const courtPhotos = [
  { src: "/images/casa-court-side.webp", alt: "Pickleball court viewed from the pool" },
  { src: "/images/casa-court-overhead.webp", alt: "Overhead view of the pickleball court" },
  { src: "/images/casa-court-building.webp", alt: "Floodlit court beside the resort" },
].map(photo => ({ ...photo, path: photo.src, caption: "" }));

export function CourtBanner({ openPlay, signedIn }: { openPlay: boolean; signedIn: boolean }) {
  return (
    <>
      <header className={booking.banner}>
        <h1>{openPlay ? "Join open play" : "Book a court"}</h1>
        <nav className={booking.actions} aria-label="Court booking links">
          {signedIn ? (
            <Link href={playerBookingsPath}><CalendarDays size={16} aria-hidden="true" /> My bookings</Link>
          ) : (
            <Link href="/court-rules">Court rules <ArrowUpRight size={16} aria-hidden="true" /></Link>
          )}
          <Link href="/resort">Book the resort <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </nav>
      </header>
      <ResortPhotos venueName="the court" photos={courtPhotos} />
    </>
  );
}
