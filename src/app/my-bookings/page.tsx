import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight, BadgeCheck, Settings, ShoppingBag } from "lucide-react";
import { z } from "zod";
import { CurrentMatches } from "@/components/current-matches";
import { DashboardRetry } from "@/components/dashboard-retry";
import { OffDutyCloseout } from "@/components/off-duty-closeout";
import { formatDate, localDate, TIME_ZONE } from "@/lib/booking";
import { pickupDeadline, pickupOrderPath, pickupOrderSchema } from "@/lib/counter-orders";
import { getCurrentMembership, getSession, getVenue } from "@/lib/data";
import { membershipApplyPath, membershipStatus } from "@/lib/membership-applications";
import { bookingSummaryColumns } from "@/lib/player-bookings";
import type { Shift } from "@/lib/pos";
import { createClient } from "@/lib/supabase/server";
import { BookingOverview } from "./booking-overview";
import styles from "./my-bookings.module.css";

export const metadata: Metadata = { title: "My bookings" };

const localHour = new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" });

export default async function MyBookings() {
  const { user, offDuty } = await getSession();
  if (!user) redirect("/login?next=/my-bookings");

  const db = await createClient();
  const now = new Date();
  const today = localDate(now);
  const hour = Number(localHour.format(now));
  const nowIso = now.toISOString();
  // PostgREST compares individual columns. For earlier starts, require enough whole hours to end after the current hour.
  const remainingToday = Array.from({ length: hour }, (_, start) =>
    `and(start_hour.eq.${start},duration.gt.${hour - start})`);
  remainingToday.push(`start_hour.gte.${hour}`);
  const upcoming = () => db.from("bookings").select(bookingSummaryColumns).eq("user_id", user.id)
    .or(`booking_date.gt.${today},and(booking_date.eq.${today},or(${remainingToday.join(",")}))`);

  const [
    { venue },
    { data: upcomingRows, error: bookingsError },
    { data: hold, error: paymentError },
    membership,
    { data: pickupRows, error: pickupError },
    openShiftResult,
  ] = await Promise.all([
    getVenue(),
    upcoming()
      .or(`status.in.(confirmed,awaiting_verification),and(status.eq.awaiting_payment,hold_expires_at.gt.${nowIso})`)
      .order("booking_date").order("start_hour").order("id").limit(3),
    upcoming()
      .eq("status", "awaiting_payment").gt("hold_expires_at", nowIso)
      .order("hold_expires_at").order("id").limit(1).maybeSingle(),
    getCurrentMembership(user.id),
    db.rpc("list_my_counter_orders"),
    offDuty ? db.rpc("pos_own_open_shift").maybeSingle() : null,
  ]);

  const openShift = openShiftResult?.data as Shift | null | undefined;
  const currentMembershipStatus = membership ? membershipStatus(membership, today) : null;
  const pickupResult = z.array(pickupOrderSchema).safeParse(pickupRows);
  const pickup = pickupResult.data
    ?.filter((order) => order.status === "pending" && Date.parse(order.expires_at) > now.getTime())
    .sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at))[0];
  const showOpenPlay = venue.schedule_config
    ? venue.schedule_config.weekly.some((block) => block.kind === "open_play") ||
      venue.schedule_config.overrides.some((period) =>
        period.end_date >= today && period.blocks.some((block) => block.kind === "open_play"))
    : venue.open_play_enabled;

  return (
    <main id="main" className={`container content-page player-dashboard ${styles.page}`}>
      <header className={styles.heading}>
        <h1>My bookings</h1>
        <Link href="/account" className={styles.textLink}>
          <Settings size={16} aria-hidden="true" /> Account settings
        </Link>
      </header>
      {offDuty && (
        <div className="notice" role="status">
          <span>Another front desk staff member is on duty today. If you’re covering the shift, ask a manager to update today’s assignment.</span>
        </div>
      )}
      {openShift && <OffDutyCloseout shift={openShift} operator={user.email ?? "Signed-in staff"} />}
      <BookingOverview
        bookings={upcomingRows ?? []}
        hold={hold ?? null}
        now={now.getTime()}
        courts={venue.courts}
        bookingsUnavailable={Boolean(bookingsError)}
        paymentUnavailable={Boolean(paymentError)}
        showOpenPlay={showOpenPlay}
      >
        <aside className={styles.sidebar} aria-label="Membership and pickup orders">
          <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-membership">
            <h2 id="customer-membership"><BadgeCheck size={18} aria-hidden="true" /> Membership</h2>
            {membership && currentMembershipStatus && (
              <>
                <span className={styles.status}
                  data-tone={currentMembershipStatus === "Active" ? "green" : membership.status === "approved" ? undefined : "amber"}>
                  {currentMembershipStatus}
                </span>
                <p className={styles.itemName}>{membership.plan_name}</p>
                {membership.status === "approved" && membership.expires_on && (
                  <p>{currentMembershipStatus === "Expired" ? "Expired on" : "Expires on"} {formatDate(membership.expires_on)}</p>
                )}
              </>
            )}
            {membership === undefined && <div className="dashboard-feedback" role="status">
              <p>Membership status couldn’t load.</p>
              <DashboardRetry label="Retry membership" />
            </div>}
            {membership === null && <p>Explore member rates and benefits.</p>}
            {currentMembershipStatus === "Awaiting payment" ? (
              <Link href={membershipApplyPath} className={styles.textLink}>
                Continue membership payment <ArrowRight size={15} aria-hidden="true" />
              </Link>
            ) : membership !== undefined && (
              <Link href={membership === null ? "/membership" : "/account#account-membership-heading"} className={styles.textLink}>
                {membership === null ? "View membership plans" : "View membership"} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            )}
          </section>
          {pickup && (
            <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-pickup">
              <h2 id="customer-pickup"><ShoppingBag size={18} aria-hidden="true" /> Pickup order</h2>
              <p className={styles.itemName}>{pickup.quantity} × {pickup.product_name}</p>
              <p>Pick up by {pickupDeadline(pickup.expires_at)}</p>
              <Link href={pickupOrderPath(pickup.product_id, pickup.id)} prefetch={false} className={styles.textLink}>
                View pickup order <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </section>
          )}
          {(pickupError || !pickupResult.success) && (
            <section className={`panel ${styles.sideCard}`} aria-labelledby="customer-pickup-error">
              <h2 id="customer-pickup-error"><ShoppingBag size={18} aria-hidden="true" /> Pickup orders</h2>
              <div className="dashboard-feedback" role="status">
                <p>Pickup orders couldn’t load.</p>
                <DashboardRetry label="Retry pickup orders" />
              </div>
            </section>
          )}
          <Link href="/order" prefetch={false} className={`${styles.textLink} ${styles.ordersLink}`}>
            My pickup orders <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </aside>
      </BookingOverview>
      <CurrentMatches />
    </main>
  );
}
