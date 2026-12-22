"use client";

import { usePathname } from "next/navigation";
import app from "./player-app.module.css";
import styles from "./player-route-loading.module.css";

function routeTitle(path: string) {
  if (path === "/my-bookings") return "Home";
  if (path === "/my-bookings/all") return "Court bookings";
  if (path === "/open-play") return "Open Play";
  if (path === "/profile") return "Profile";
  if (path === "/account") return "Settings";
  if (path === "/book") return "Book a court";
  if (path === "/resort") return "Reserve the resort";
  if (path === "/resort/reservations") return "My resort reservations";
  if (path === "/order" || path.startsWith("/order/")) return "Pickup orders";
  if (path === "/membership" || path.startsWith("/membership/")) return "Membership";
  return "Reservation details";
}

export function PlayerRouteLoading() {
  const path = usePathname();
  const title = routeTitle(path);
  return <main id="main" className={`${app.page} player-dashboard`} aria-busy="true">
    <p className="sr-only" role="status">Loading {title}…</p>
    <header className={app.header}><h1>{title}</h1></header>
    <div className={styles.cards} aria-hidden="true">
      <div className={`${app.card} ${styles.summary}`}>
        <span className={styles.block} /><span className={styles.line} /><span className={styles.short} />
      </div>
      <div className={app.card}>
        {Array.from({ length: 3 }, (_, index) => <div className={styles.row} key={index}>
          <span className={styles.tile} /><div><span className={styles.line} /><span className={styles.short} /></div>
        </div>)}
      </div>
    </div>
  </main>;
}
