import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getSession, getVenue } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { BookingDetail } from "@/components/booking-detail";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { reservationsForDateHref } from "@/lib/workspace";
import type { Booking } from "@/lib/types";

export default async function StaffCourtReservation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { staff } = await getSession();
  if (!staff || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { venue, ready } = await getVenue();
  if (!ready) notFound();
  const db = await createClient();
  await db.rpc("expire_unpaid_holds");
  const { data, error } = await db.from("bookings").select("*").eq("id", id).single();
  if (error || !data) notFound();
  const booking = data as Booking;
  return <>
    <WorkspacePageHeading title="Court reservation" description={booking.reference} actions={
      <Link className="console-button" href={booking.resort_booking_id
        ? `/admin/resort/${booking.resort_booking_id}`
        : reservationsForDateHref(booking.booking_date, booking.reference)}>
        <ArrowLeft size={16} aria-hidden="true" /> {booking.resort_booking_id ? "Resort reservation" : "Manage reservation"}
      </Link>
    } />
    <BookingDetail booking={booking} venue={venue} owner={false} />
  </>;
}
