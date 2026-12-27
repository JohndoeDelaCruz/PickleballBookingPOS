import { BookingPlaceholders } from "@/components/booking-layout";
import layout from "@/components/player-page.module.css";
import { DetailBanner } from "./banner";

export default function Loading() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`}>
      <DetailBanner />
      <BookingPlaceholders />
    </main>
  );
}
