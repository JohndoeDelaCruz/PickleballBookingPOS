import layout from "@/components/player-page.module.css";
import booking from "@/components/booking-layout.module.css";
import styles from "./membership.module.css";

export default function LoadingMembership() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <header className={`${booking.banner} ${styles.banner}`}>
        <h1>Membership</h1>
      </header>
      <div role="status" className={booking.placeholders}>
        <span className="sr-only">Loading membership…</span>
        <span aria-hidden="true" /><span aria-hidden="true" />
      </div>
    </main>
  );
}
