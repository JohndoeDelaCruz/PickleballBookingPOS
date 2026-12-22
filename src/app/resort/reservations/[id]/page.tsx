import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession, getVenue } from "@/lib/data";
import { activeCourts } from "@/lib/courts";
import { getResortReservation, getResortSettings } from "@/lib/resort-data";
import { createClient } from "@/lib/supabase/server";
import { ResortBookingDetail } from "@/components/resort-booking-detail";
import styles from "@/components/resort.module.css";

export const metadata: Metadata = { title: "Resort reservation details", robots: { index: false, follow: false } };
export default async function ResortDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { user, staff } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/resort/reservations/${id}`)}`);
  const [booking, { venue }, settings] = await Promise.all([getResortReservation(id), getVenue(), getResortSettings()]);
  if (!booking) notFound();
  const db = await createClient();
  const { data } = await db.from("bookings").select("id,booking_date,start_hour,duration,status,total_amount").eq("resort_booking_id", id).order("booking_date").order("start_hour");
  return <main id="main" className={styles.page}>
    <header className={styles.heading}><Link href={staff ? "/admin/resort" : "/resort/reservations"} className="breadcrumb">← Resort reservations</Link><h1>Resort reservation details</h1></header>
    <ResortBookingDetail booking={booking} venue={venue} settings={settings} courts={activeCourts(venue.courts)} linked={data ?? []} owner={booking.user_id===user.id} staff={staff} />
  </main>;
}
