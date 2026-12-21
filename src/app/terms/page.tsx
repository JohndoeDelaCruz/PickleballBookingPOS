import type { Metadata } from "next";
import Link from "next/link";
import { getVenue } from "@/lib/data";

export const metadata: Metadata = { title: "Terms of service" };

export default async function TermsPage() {
  const { venue } = await getVenue();
  return (
    <main id="main" className="container content-page narrow">
      <div className="page-heading"><h1>Terms of service</h1><p>Using the {venue.name} booking website.</p></div>
      <div className="prose">
        <h2>Account information</h2>
        <p>Provide accurate booking and contact details and keep your account credentials secure.</p>
        <h2>Reservations</h2>
        <p>Availability, session limits and rates are shown when you book. GCash payments require staff verification. Settle any remaining balance at the venue before playing.</p>
        <h2>Cancellation and refunds</h2>
        <p>{venue.cancellation_policy}</p>
        <h2>Venue rules</h2>
        <p>Review the <Link href="/court-rules">court rules</Link> before your visit.</p>
        <h2>Privacy and questions</h2>
        <p>Read our <Link href="/privacy">privacy policy</Link> for account information. Use the <Link href="/#visit">venue contact details</Link> for booking questions.</p>
      </div>
    </main>
  );
}
