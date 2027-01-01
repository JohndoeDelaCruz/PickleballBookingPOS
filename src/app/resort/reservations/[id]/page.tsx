import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession, getVenue } from "@/lib/data";
import { activeCourts } from "@/lib/courts";
import { resortStayFilters } from "@/lib/resort";
import { getResortReservation, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortBookingDetail } from "@/components/resort-booking-detail";
import layout from "@/components/player-page.module.css";
import shell from "@/components/booking-layout.module.css";
import { StayBanner } from "./banner";
import { StayDetail } from "./stay-detail";

export const metadata: Metadata = { title: "Resort reservation details", robots: { index: false, follow: false } };
export default async function ResortDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user, staff } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/resort/reservations/${id}`)}`);
  const [booking, { venue }, settings] = await Promise.all([getResortReservation(id), getVenue(), getResortSettings()]);
  if (!booking) notFound();
  const db = await createClient();
  const { data, error } = await db.from("bookings").select("id,court_id,booking_date,start_hour,duration,status,total_amount").eq("resort_booking_id", id).order("booking_date").order("start_hour");
  const owner = booking.user_id === user.id;
  const props = { booking, venue, settings, courts: activeCourts(venue.courts), linked: data ?? [], owner, staff };
  return (
    <main id="main" className={`${layout.page} ${shell.surface} player-dashboard`}>
      <StayBanner
        staff={staff}
        guestCourt={owner && booking.status === "confirmed" && !!settings && props.courts.length > 0
          && booking.end_at > resortStayFilters(new Date()).localNow}
        payment={owner && booking.status === "awaiting_payment"}
      />
      {error && <p className="notice" role="status">Court bookings couldn’t be loaded. Refresh to try again.</p>}
      {staff && !owner ? <ResortBookingDetail {...props} /> : <StayDetail {...props} />}
    </main>
  );
}
