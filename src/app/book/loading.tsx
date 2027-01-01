import layout from "@/components/player-page.module.css";
import booking from "@/components/booking-layout.module.css";
import { BookingHero } from "@/components/booking-hero";

export default function LoadingCourt() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <BookingHero kind="court" />
      <div className={booking.loadingViews} aria-hidden="true" />
      <div role="status" className={booking.placeholders}>
        <span className="sr-only">Loading the court schedule…</span>
        <span aria-hidden="true" /><span aria-hidden="true" />
      </div>
    </main>
  );
}
