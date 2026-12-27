import layout from "@/components/player-page.module.css";
import { BookingBanner, BookingPlaceholders } from "@/components/booking-layout";
import styles from "@/components/booking-layout.module.css";

export default function LoadingBookings() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <BookingBanner />
      <div className={styles.loadingViews} aria-hidden="true" />
      <BookingPlaceholders />
    </main>
  );
}
