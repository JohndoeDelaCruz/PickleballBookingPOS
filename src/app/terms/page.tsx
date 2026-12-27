import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ClipboardCheck, ReceiptText, ShieldCheck, UserRound } from "lucide-react";
import { GuidePage } from "@/components/guide-page";
import { getVenue } from "@/lib/data";

export const metadata: Metadata = { title: "Terms of service" };

export default async function TermsPage() {
  const { venue } = await getVenue();
  const sections = [
    {
      id: "account-information",
      title: "Account information",
      icon: UserRound,
      content: <p>Provide accurate booking and contact details and keep your account credentials secure.</p>,
    },
    {
      id: "reservations",
      title: "Reservations",
      icon: CalendarDays,
      content: (
        <p>
          Availability, session limits and rates are shown when you book.
          GCash payments require staff verification. Settle any remaining
          balance at the venue before playing.
        </p>
      ),
    },
    {
      id: "cancellation-and-refunds",
      title: "Cancellation and refunds",
      icon: ReceiptText,
      content: <p>{venue.cancellation_policy}</p>,
    },
    {
      id: "venue-rules",
      title: "Venue rules",
      icon: ClipboardCheck,
      content: <p>Review the <Link href="/court-rules">court rules</Link> before your visit.</p>,
    },
    {
      id: "privacy-and-questions",
      title: "Privacy and questions",
      icon: ShieldCheck,
      content: (
        <p>
          Read our <Link href="/privacy">privacy policy</Link> for account information.
          Use the <Link href="/#visit">venue contact details</Link> for booking questions.
        </p>
      ),
    },
  ];

  return (
    <GuidePage
      label="Terms of service"
      sections={sections}
      footer={<h2><Link href="/privacy">Privacy policy <ArrowUpRight size={22} aria-hidden="true" /></Link></h2>}
    >
      <h1>Terms of <em>service</em></h1>
      <p>Using the {venue.name} booking website.</p>
    </GuidePage>
  );
}
