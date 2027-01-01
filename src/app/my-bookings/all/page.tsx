import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, CircleHelp, Clock3, Plus } from "lucide-react";
import app from "@/components/player-app.module.css";
import { DashboardRetry } from "@/components/dashboard-retry";
import { DashboardLink } from "@/components/dashboard-link";
import { equipmentBookingLabel, formatDate, formatHour, money, upcomingBookingFilters } from "@/lib/booking";
import { courtName } from "@/lib/courts";
import { getSession, getVenue } from "@/lib/data";
import { bookingPayments } from "@/lib/payment";
import { playerBookingsPath, playerOpenPlayBookingPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";
import { bookingStatusLabel, type Booking } from "@/lib/types";
import layout from "@/components/player-page.module.css";
import styles from "@/components/booking-layout.module.css";
import { BookingBanner, BookingDate, BookingPlaceholders, BookingViews } from "@/components/booking-layout";

export const metadata: Metadata = { title: "Bookings", robots: { index: false, follow: false } };
const pageSize = 12;

function bookingsHref(all: boolean, page = 1) {
  const query = new URLSearchParams();
  if (all) query.set("view", "all");
  else if (page > 1) query.set("view", "upcoming");
  if (page > 1) query.set("page", String(page));
  return query.size ? `${playerBookingsPath}?${query}` : playerBookingsPath;
}

export default async function AllBookings({ searchParams }: {
  searchParams: Promise<{ page?: string; view?: string }>;
}) {
  const [{ user, staff }, params] = await Promise.all([getSession(), searchParams]);
  const requestedPage = Number(params.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 100_000 ? requestedPage : 1;
  const all = staff || params.view === "all" || (params.view === undefined && page > 1);
  if (!user) redirect(`/login?next=${encodeURIComponent(bookingsHref(all, page))}`);

  return (
    <main id="main" className={`${staff ? app.page : layout.page} ${styles.surface} player-dashboard`}>
      {staff ? <header className={app.header}>
        <h1>Court bookings</h1>
        <div className={styles.headingActions}>
          <DashboardLink href="/resort/reservations" className={app.quietAction} prefetchOnIntent={false}>Resort reservations</DashboardLink>
          <DashboardLink href="/book" className={app.action} prefetchOnIntent={false}><Plus size={18} aria-hidden="true" /> Book a court</DashboardLink>
        </div>
      </header> : (
        <>
          <BookingBanner />
          <BookingViews all={all} />
        </>
      )}
      <Suspense key={`${all}:${page}`} fallback={<BookingPlaceholders />}>
        <BookingList userId={user.id} player={!staff} all={all} page={page} />
      </Suspense>
    </main>
  );
}

async function BookingList({ userId, player, all, page }: { userId: string; player: boolean; all: boolean; page: number }) {
  const [{ ready, venue }, db] = await Promise.all([getVenue(), createClient()]);
  const { dateFilter, statusFilter, today, hour } = upcomingBookingFilters(new Date());
  if (ready) await db.rpc("expire_unpaid_holds");
  const offset = (page - 1) * pageSize;
  const query = db.from("bookings").select("*").eq("user_id", userId)
    .order("booking_date", { ascending: !all })
    .order("start_hour", { ascending: !all }).order("id").range(offset, offset + pageSize);
  const { data, error } = ready ? await (all ? query : query.or(dateFilter).or(statusFilter)) : { data: [], error: null };
  const bookings = (data ?? []).slice(0, pageSize) as Booking[];
  const hasNext = (data?.length ?? 0) > pageSize;
  if (page > 1 && (error?.code === "PGRST103" || (!error && !bookings.length))) redirect(bookingsHref(all));

  return (
    <>
      {error ? <div className="dashboard-feedback" role="status"><p>Bookings couldn’t load.</p><DashboardRetry label="Retry bookings" /></div> : bookings.length ? (
        <ul className={player ? styles.tickets : `${app.card} ${styles.list}`} role="list" aria-label={all ? "All bookings" : "Upcoming bookings"}>
          {bookings.map((booking, index) => {
            const { id, booking_date: date, start_hour: start, duration, status, reference } = booking;
            const title = booking.booking_type === "open_play" ? "Open Play"
              : booking.court_id === null ? "Private court" : courtName(venue.courts, booking.court_id);
            const { balance } = bookingPayments(booking);
            const ended = date < today || (date === today && start + duration <= hour);
            const inProgress = !ended && date === today && start <= hour && status === "confirmed";
            const statusLabel = inProgress ? "In progress" : status === "confirmed" && ended ? "Past reservation" : bookingStatusLabel(booking);
            const month = date.slice(0, 7);
            const passes = booking.booking_type === "open_play"
              ? `${booking.participant_count} ${booking.participant_count === 1 ? "pass" : "passes"}` : null;
            const payment = status === "confirmed" ? (balance > 0 ? `${money(balance)} balance` : "Fully paid") : null;
            if (player) return (
              <li key={id}>
                {month !== bookings[index - 1]?.booking_date.slice(0, 7) && (
                  <h2 className={styles.month}>{formatDate(date, { month: "long", year: "numeric" })}</h2>
                )}
                <DashboardLink href={`/booking/${id}`} className={styles.ticket} prefetchOnIntent={false}
                  data-inactive={ended || status === "cancelled" || status === "expired" || undefined}>
                  <BookingDate date={date} />
                  <div className={styles.session}>
                    <strong>{title}{passes && <span> · {passes}</span>}</strong>
                    <span className={styles.time}><Clock3 size={15} aria-hidden="true" /> {formatHour(start)}–{formatHour(start + duration)}</span>
                    {booking.equipment_rental && <span>Includes {equipmentBookingLabel(booking)}</span>}
                  </div>
                  <div className={styles.reference}><span>Reference</span> {reference}</div>
                  <div className={styles.state}>
                    <span className={styles.status} data-status={ended && status === "confirmed" ? "past" : status}>{statusLabel}</span>
                    {payment && <span>{payment}</span>}
                  </div>
                  <ChevronRight className={styles.chevron} size={19} aria-hidden="true" />
                </DashboardLink>
              </li>
            );
            return (
              <li key={id}>
                <DashboardLink href={`/booking/${id}`} className={styles.row} prefetchOnIntent={false}
                  aria-label={`View booking for ${title}, ${formatDate(date)}, ${formatHour(start)}. ${statusLabel}.`}>
                  <span className={styles.dateTile} aria-hidden="true">
                    <strong>{formatDate(date, { day: "numeric" })}</strong>
                    <span>{formatDate(date, { month: "short" })}</span>
                  </span>
                  <div className={styles.details}>
                    <div className={styles.rowTitle}>
                      <strong>{title}</strong>
                      <span className={styles.status} data-status={ended && status === "confirmed" ? "past" : status}>{statusLabel}</span>
                    </div>
                    <p><time dateTime={date}>{formatDate(date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</time>
                      <span> · {formatHour(start)}–{formatHour(start + duration)}</span></p>
                    {passes && <p>{passes}</p>}
                    {booking.equipment_rental && <p>Includes {equipmentBookingLabel(booking)}</p>}
                    <p className={styles.rowFoot}>{reference}
                      {payment && <span>{payment}</span>}
                    </p>
                  </div>
                </DashboardLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <section className={player ? styles.noBookings : styles.empty}>
          {!player && <span className={app.iconTile}><CalendarDays size={20} aria-hidden="true" /></span>}
          <h2>{!ready ? "Reservations are opening soon" : all ? "No bookings yet" : "No upcoming bookings"}</h2>
          {ready && <p>Find a court time or reserve a pass for a scheduled Open Play session.</p>}
          {ready && <Link href={playerOpenPlayBookingPath} className={styles.emptyAction}>
            Join Open Play {player && <ArrowRight size={16} aria-hidden="true" />}
          </Link>}
        </section>
      )}
      {!error && (page > 1 || hasNext) && (
        <nav className={styles.pages} aria-label="Booking pages">
          {page > 1 && <Link className={app.quietAction} href={bookingsHref(all, page - 1)}>{player && <ChevronLeft size={16} aria-hidden="true" />} Previous</Link>}
          <span>Page {page}</span>
          {hasNext && <Link className={app.quietAction} href={bookingsHref(all, page + 1)}>Next {player && <ChevronRight size={16} aria-hidden="true" />}</Link>}
        </nav>
      )}
      {bookings.some(({ status }) => status === "awaiting_verification") && (
        <p className={styles.note}><CircleHelp size={16} aria-hidden="true" /> Your booking is confirmed once staff verify your GCash payment.</p>
      )}
    </>
  );
}
