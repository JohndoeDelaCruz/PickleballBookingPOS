import layout from "@/components/player-page.module.css";
import { BookingHero } from "@/components/booking-hero";
import { BookingPlaceholders } from "@/components/booking-layout";

export default function LoadingResort() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <BookingHero kind="resort" />
      <BookingPlaceholders />
    </main>
  );
}
