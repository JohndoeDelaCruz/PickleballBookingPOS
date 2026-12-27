import { ArrowUpRight, CalendarDays, History, Plus } from "lucide-react";
import { DashboardLink } from "@/components/dashboard-link";
import { formatDate } from "@/lib/booking";
import { playerBookingsPath } from "@/lib/player";
import styles from "./booking-layout.module.css";

const staysPath = "/resort/reservations";

export function BookingBanner({ resort = false }: { resort?: boolean }) {
  return (
    <header className={styles.banner} data-resort={resort || undefined}>
      <h1>{resort ? "Resort" : "Court"} <em>{resort ? "stays" : "bookings"}</em></h1>
      <div className={styles.actions}>
        <DashboardLink href={resort ? "/resort" : "/book"} prefetchOnIntent={false}>
          <Plus size={18} aria-hidden="true" /> {resort ? "Book the resort" : "Book a court"}
        </DashboardLink>
        <DashboardLink href={resort ? playerBookingsPath : staysPath} prefetchOnIntent={false}>
          {resort ? "Court bookings" : "Resort reservations"} <ArrowUpRight size={16} aria-hidden="true" />
        </DashboardLink>
      </div>
    </header>
  );
}

export function BookingViews({ all, resort = false }: { all: boolean; resort?: boolean }) {
  const path = resort ? staysPath : playerBookingsPath;
  return (
    <nav className={styles.views} aria-label={resort ? "Resort stay views" : "Booking views"}>
      <DashboardLink href={path} aria-current={!all ? "page" : undefined} scroll={false} prefetchOnIntent={false}>
        <CalendarDays size={17} aria-hidden="true" /> Upcoming
      </DashboardLink>
      <DashboardLink href={`${path}?view=all`} aria-current={all ? "page" : undefined} scroll={false} prefetchOnIntent={false}>
        <History size={17} aria-hidden="true" /> {resort ? "All stays" : "All bookings"}
      </DashboardLink>
    </nav>
  );
}

export function BookingDate({ date }: { date: string }) {
  return (
    <time className={styles.stub} dateTime={date}>
      <span aria-hidden="true">{formatDate(date, { month: "short" })}</span>
      <strong aria-hidden="true">{formatDate(date, { day: "numeric" })}</strong>
      <span aria-hidden="true">{formatDate(date, { weekday: "short" })}</span>
      <span className="sr-only">{formatDate(date)}</span>
    </time>
  );
}

export function BookingPlaceholders() {
  return (
    <div className={styles.placeholders} role="status">
      <span className="sr-only">Loading bookings…</span>
      {Array.from({ length: 3 }, (_, index) => <span key={index} aria-hidden="true" />)}
    </div>
  );
}
