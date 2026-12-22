import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession, getVenue } from "@/lib/data";
import { activeCourts } from "@/lib/courts";
import { getResortReservation, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortBookingDetail } from "@/components/resort-booking-detail";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";

export default async function StaffResortDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { staff } = await getSession();
  if (!staff || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [booking, { venue }, settings] = await Promise.all([getResortReservation(id), getVenue(), getResortSettings()]);
  if (!booking) notFound();
  const db = await createClient();
  const { data: linked, error } = await db.from("bookings")
    .select("id,booking_date,start_hour,duration,status,total_amount").eq("resort_booking_id", id)
    .order("booking_date").order("start_hour");
  return <>
    <WorkspacePageHeading title={booking.customer_name} description={`Resort reservation · ${booking.reference}`}
      actions={<Link className="console-button" href="/admin/resort"><ArrowLeft size={16} aria-hidden="true" /> Resort reservations</Link>} />
    {error && <p className="notice" role="status">Linked court reservations couldn’t be loaded. Refresh to try again.</p>}
    <ResortBookingDetail booking={booking} venue={venue} settings={settings} courts={activeCourts(venue.courts)}
      linked={linked ?? []} owner={false} staff />
  </>;
}
