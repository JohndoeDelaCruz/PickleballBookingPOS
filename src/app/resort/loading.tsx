import layout from "@/components/player-page.module.css";
import booking from "@/components/booking-layout.module.css";
import { BookingPlaceholders } from "@/components/booking-layout";

export default function LoadingResort() {
  return (
    <main id="main" className={`${layout.page} ${booking.surface} player-dashboard`} aria-busy="true">
      <header className={booking.banner} data-resort>
        <h1>Book the <em>resort</em></h1>
      </header>
      <BookingPlaceholders />
    </main>
  );
}
