import { BookingPlaceholders } from "@/components/booking-layout";
import layout from "@/components/player-page.module.css";
import { StayBanner } from "./banner";

export default function Loading() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`}>
      <StayBanner />
      <BookingPlaceholders />
    </main>
  );
}
