import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { BookingBanner, BookingDate, BookingPlaceholders, BookingViews } from "@/components/booking-layout";
import { DashboardLink } from "@/components/dashboard-link";
import { DashboardRetry } from "@/components/dashboard-retry";
import styles from "@/components/booking-layout.module.css";
import layout from "@/components/player-page.module.css";
import { formatDate, formatHour, money } from "@/lib/booking";
import { getSession } from "@/lib/data";
import { resortStatusLabels, resortStayFilters, type ResortBooking } from "@/lib/resort";
import { getMyResortReservations } from "@/lib/resort-data";
import stay from "./stays.module.css";

export const metadata: Metadata = { title: "Resort stays", robots: { index: false, follow: false } };

export default async function ResortReservationsPage({ searchParams }: {
  searchParams: Promise<{ view?: string }>;
}) {
  const [{ user }, { view }] = await Promise.all([getSession(), searchParams]);
  const all = view === "all";
  if (!user) {
    const next = all ? "/resort/reservations?view=all" : "/resort/reservations";
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  return (
    <main id="main" className={`${layout.page} ${styles.surface} player-dashboard`}>
      <BookingBanner resort />
      <BookingViews resort all={all} />
      <Suspense key={view} fallback={<BookingPlaceholders />}>
        <StayList userId={user.id} all={all} />
      </Suspense>
    </main>
  );
}

async function StayList({ userId, all }: { userId: string; all: boolean }) {
  const filters = resortStayFilters(new Date());
  const reservations = await getMyResortReservations(userId, all ? undefined : filters);
  if (!reservations) return (
    <div className="dashboard-feedback" role="status">
      <p>Resort stays couldn’t load.</p>
      <DashboardRetry label="Retry resort stays" />
    </div>
  );

  if (!reservations.length) return (
    <section className={`${styles.noBookings} ${stay.empty}`}>
      <h2>{all ? "No resort stays yet" : "No upcoming resort stays"}</h2>
      <p>Explore resort packages and choose a date for your stay.</p>
      <Link href="/resort" className={styles.emptyAction}>
        View packages <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );

  return (
    <ul className={styles.tickets} role="list" aria-label={all ? "All stays" : "Upcoming stays"}>
      {reservations.map((reservation, index) => {
        const date = reservation.start_at.slice(0, 10);
        return (
          <li key={reservation.id}>
            {date.slice(0, 7) !== reservations[index - 1]?.start_at.slice(0, 7) && (
              <h2 className={styles.month}>{formatDate(date, { month: "long", year: "numeric" })}</h2>
            )}
            <StayTicket reservation={reservation} localNow={filters.localNow} />
          </li>
        );
      })}
    </ul>
  );
}

function StayTicket({ reservation, localNow }: { reservation: ResortBooking; localNow: string }) {
  const { id, package_name, start_at, end_at, guest_count, reference, status, total_cents } = reservation;
  const ended = end_at.slice(0, 19) <= localNow;
  const inactive = ended || status === "cancelled" || status === "expired" || status === "no_show";
  const inProgress = status === "confirmed" && !ended && start_at.slice(0, 19) <= localNow;
  return (
    <DashboardLink href={`/resort/reservations/${id}`} prefetchOnIntent={false}
      className={styles.ticket} data-inactive={inactive || undefined}>
      <BookingDate date={start_at.slice(0, 10)} />
      <div className={styles.session}>
        <strong>{package_name} <span>· {guest_count} {guest_count === 1 ? "guest" : "guests"}</span></strong>
        <div className={stay.times}>
          <span>Check-in</span><StayTime timestamp={start_at} />
          <span>Checkout</span><StayTime timestamp={end_at} />
        </div>
      </div>
      <div className={styles.reference}><span>Reference</span> {reference}</div>
      <div className={styles.state}>
        <span className={styles.status} data-status={ended && status === "confirmed" ? "past" : status}>
          {inProgress ? "In progress" : resortStatusLabels[status]}
        </span>
        <strong className={stay.total}>{money(total_cents / 100)} total</strong>
      </div>
      <ChevronRight className={styles.chevron} size={19} aria-hidden="true" />
    </DashboardLink>
  );
}

function StayTime({ timestamp }: { timestamp: string }) {
  return (
    <time dateTime={timestamp}>
      {formatDate(timestamp.slice(0, 10), { month: "short", day: "numeric" })} · {formatHour(Number(timestamp.slice(11, 13)))}
    </time>
  );
}
