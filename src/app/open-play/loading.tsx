import layout from "@/components/player-page.module.css";
import bookings from "@/components/booking-layout.module.css";
import { OpenPlayBanner } from "./open-play-views";

export default function LoadingOpenPlay() {
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <OpenPlayBanner />
      <div className={bookings.loadingViews} aria-hidden="true" />
      <div role="status" className={bookings.placeholders}>
        <span className="sr-only">Loading Open Play…</span>
        <span aria-hidden="true" /><span aria-hidden="true" />
      </div>
    </main>
  );
}
