import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, ChevronDown, MessageCircle } from "lucide-react";
import { benefitIcons } from "@/components/membership-benefit-icons";
import { getCurrentMembership, getMembershipPlans, getSession, getVenueSettings } from "@/lib/data";
import { money } from "@/lib/booking";
import { membershipApplyPath, membershipStatus } from "@/lib/membership-applications";
import { isPublishedMembershipPlan, publishedMembershipDetails } from "@/lib/membership";
import layout from "@/components/player-page.module.css";
import booking from "@/components/booking-layout.module.css";
import styles from "./membership.module.css";

export const metadata: Metadata = {
  title: "Membership plans",
  description: "Explore venue membership plans, prices, and player benefits.",
};

export default async function MembershipPage() {
  const { user, role } = await getSession();
  const [plans, venue, application] = await Promise.all([
    getMembershipPlans(), getVenueSettings(), user ? getCurrentMembership(user.id) : null,
  ]);
  const status = application && membershipStatus(application);
  const inProgress = status === "Active" || status === "Pending verification" || status === "Awaiting payment";
  const facebook = venue?.facebook_url;
  const publishedPlans = plans.filter(isPublishedMembershipPlan)
    .map((plan) => ({ id: plan.id, details: publishedMembershipDetails(plan) }));
  return (
    <main id="main" className={`${layout.page} ${styles.page} player-dashboard`}>
      <header className={`${booking.banner} ${styles.banner}`}>
        <h1>Membership <em>plans</em></h1>
        <div className={booking.actions}>
          <a href={facebook || "/#visit"} target={facebook ? "_blank" : undefined} rel={facebook ? "noreferrer" : undefined}>
            <MessageCircle size={16} aria-hidden="true" /> Contact venue
          </a>
          <Link href="/court-rules">Court rules <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
      </header>
      {(role === "owner" || role === "manager") && (
        <Link href="/admin/settings#venue-membership" className="text-link">
          Edit membership details <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      )}
      {inProgress && application && (
        <div className={styles.current}>
          <strong><BadgeCheck size={20} aria-hidden="true" />{application.plan_name} · {status}</strong>
          <Link href={membershipApplyPath}>
            {status === "Awaiting payment" ? "Continue payment" : "View membership"}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}
      {!publishedPlans.length && <p className="notice">Membership plans are currently unavailable.</p>}
      <div className={styles.plans}>
        {publishedPlans.map(({ id, details }) => (
          <section key={id} className={styles.plan} data-annual={id === "annual" || undefined} aria-labelledby={`${id}-membership-price`}>
            <div className={styles.pass}>
              <h2 id={`${id}-membership-price`}>{details.plan_name}</h2>
              <p className={styles.price}><strong>{money(details.price_cents / 100)}</strong><span>/ {details.price_period}</span></p>
              {!inProgress && details.price_cents > 0 && (
                <Link href={`${membershipApplyPath}?plan=${id}`} className={styles.apply} aria-label={`Apply now for ${details.plan_name}`}>
                  Apply now <ArrowRight size={17} aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className={styles.benefits} id={`${id}-membership-benefits`}>
              {details.benefits.length > 0 && <>
                <h3>What’s included</h3>
                <ul role="list">
                  {details.benefits.map(({ icon, title, description }, index) => {
                    const { Icon } = benefitIcons[icon];
                    return <li key={index}>
                      <details className={styles.benefit}>
                        <summary><Icon size={18} aria-hidden="true" /> <span>{title}</span> <ChevronDown size={15} aria-hidden="true" /></summary>
                        <p>{description}</p>
                      </details>
                    </li>;
                  })}
                </ul>
              </>}
            </div>
            <details className={styles.terms}>
              <summary>Plan details <ChevronDown size={16} aria-hidden="true" /></summary>
              <h3 id={`${id}-membership-heading`}>{details.heading}</h3>
              <p>{details.introduction}</p>
              <p>{details.validity}</p>
              <p>{details.redemption}</p>
            </details>
          </section>
        ))}
      </div>
    </main>
  );
}
