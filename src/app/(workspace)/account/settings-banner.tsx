import { ArrowUpRight, Pencil } from "lucide-react";
import { DashboardLink } from "@/components/dashboard-link";
import bookings from "@/components/booking-layout.module.css";
import { playerProfilePath } from "@/lib/player";
import styles from "./settings.module.css";

export function SettingsBanner() {
  return (
    <header className={`${bookings.banner} ${styles.banner}`}>
      <h1>Account <em>settings</em></h1>
      <div className={bookings.actions}>
        <DashboardLink href={`${playerProfilePath}#edit-player-profile`} prefetchOnIntent={false}>
          <Pencil size={16} aria-hidden="true" /> Edit profile
        </DashboardLink>
        <DashboardLink href="/" prefetchOnIntent={false}>
          Visit website <ArrowUpRight size={16} aria-hidden="true" />
        </DashboardLink>
      </div>
    </header>
  );
}
