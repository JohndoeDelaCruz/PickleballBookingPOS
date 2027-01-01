import layout from "@/components/player-page.module.css";
import booking from "@/components/booking-layout.module.css";
import styles from "@/components/booking-calendar.module.css";

export default function LoadingCourt() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <header className={`${booking.banner} ${styles.banner}`}>
        <h1>Court <em>booking</em></h1>
      </header>
      <div className={booking.loadingViews} aria-hidden="true" />
      <div role="status" className={booking.placeholders}>
        <span className="sr-only">Loading the court schedule…</span>
        <span aria-hidden="true" /><span aria-hidden="true" />
      </div>
    </main>
  );
}
