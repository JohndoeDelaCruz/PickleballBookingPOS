import layout from "@/components/player-page.module.css";
import booking from "@/components/booking-layout.module.css";

export default function LoadingCourt() {
  return (
    <main id="main" className={`${layout.page} ${booking.surface} player-dashboard`} aria-busy="true">
      <header className={booking.banner}>
        <h1>Book a court</h1>
      </header>
      <div className={booking.loadingViews} aria-hidden="true" />
      <div role="status" className={booking.placeholders}>
        <span className="sr-only">Loading the court schedule…</span>
        <span aria-hidden="true" /><span aria-hidden="true" />
      </div>
    </main>
  );
}
