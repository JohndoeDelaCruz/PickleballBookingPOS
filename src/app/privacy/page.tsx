import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ClipboardList, Database, LockKeyhole, Mail, SlidersHorizontal } from "lucide-react";
import { GuidePage } from "@/components/guide-page";
import { getVenue } from "@/lib/data";

export const metadata: Metadata = { title: "Privacy policy" };

export default async function Privacy() {
  const { venue } = await getVenue();
  const sections = [
    {
      id: "information-we-collect",
      title: "Information we collect",
      icon: ClipboardList,
      content: (
        <>
          <p>
            When you create an account, we collect your email address and name.
            When you reserve a court, we also collect your mobile number,
            reservation details, and any GCash payment reference you submit.
          </p>
          <p>
            Staff also records payment methods, worker names, and operational
            notes for the venue’s private daily logs and finance reports.
          </p>
        </>
      ),
    },
    {
      id: "how-we-use-your-information",
      title: "How we use your information",
      icon: Database,
      content: (
        <>
          <p>
            We use these details to manage accounts, reserve court time, verify
            payments, provide booking updates, and respond to questions. Payment
            records also support staff sales reports and recordkeeping.
          </p>
          <p>
            Payment verification is performed by venue staff. The website does
            not collect card information, GCash PINs, or one-time passwords.
          </p>
        </>
      ),
    },
    {
      id: "storage-and-access",
      title: "Storage and access",
      icon: LockKeyhole,
      content: (
        <p>
          Account and booking information is stored using Supabase. You can
          access your own reservations. Authorized venue staff can access
          reservation details to operate the courts and verify payments. Session
          cookies keep you signed in.
        </p>
      ),
    },
    {
      id: "your-choices",
      title: "Your choices",
      icon: SlidersHorizontal,
      content: (
        <p>
          You can delete your account in Account settings. Contact the venue to
          request access to or correction of your account information. Some
          reservation or payment records may need to be retained for operational
          or recordkeeping purposes.
        </p>
      ),
    },
    {
      id: "contact",
      title: "Contact",
      icon: Mail,
      content: (
        <p>
          {venue.email ? (
            <>
              For privacy questions and account requests, email{" "}
              <a href={`mailto:${venue.email}`}>{venue.email}</a>.
            </>
          ) : (
            `Please contact ${venue.name} staff directly for privacy questions or account requests. Contact details will be added here before reservations open.`
          )}
        </p>
      ),
    },
  ];

  return (
    <GuidePage
      label="Privacy policy"
      resort
      sections={sections}
      footer={<h2><Link href="/terms">Terms of service <ArrowUpRight size={22} aria-hidden="true" /></Link></h2>}
    >
      <small>YOUR DETAILS, HANDLED WITH CARE</small>
      <h1>Privacy <em>policy</em></h1>
      <p>How {venue.name} uses information you share through this website.</p>
    </GuidePage>
  );
}
