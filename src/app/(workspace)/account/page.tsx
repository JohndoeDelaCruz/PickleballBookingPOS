import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, ChevronRight } from "lucide-react";
import { getCurrentMembership, getSession } from "@/lib/data";
import { accountRoleLabels } from "@/lib/account-roles";
import { ChangePasswordForm } from "@/components/change-password-form";
import { DeleteOwnAccount } from "@/components/account-deletion";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { MembershipStatus } from "@/components/membership-status";
import { PlayerProfileVisits } from "@/components/player-profile-visits";
import layout from "@/components/player-page.module.css";
import { DashboardRetry } from "@/components/dashboard-retry";
import { playerProfilePath } from "@/lib/player";
import { getPlayerProfile, getPlayerProfileVisitCount } from "@/lib/player-data";
import { signOutPlayer } from "./actions";
import { PlayerSignOutButton } from "./player-sign-out-button";
import { PlayerPasswordSection } from "./player-password-section";
import { SettingsBanner } from "./settings-banner";
import styles from "./settings.module.css";

export const metadata: Metadata = {
  title: "Account settings",
  robots: { index: false, follow: false },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ signout?: string }> }) {
  const { user, staff, role } = await getSession();
  if (!user) redirect("/login?next=/account");
  const [application, visits, player] = await Promise.all([
    getCurrentMembership(user.id), staff ? null : getPlayerProfileVisitCount(), staff ? null : getPlayerProfile(user.id),
  ]);
  if (staff) return (
    <>
      <WorkspacePageHeading title="Account settings" />
      <div className="workspace-account-grid">
        <ChangePasswordForm />
        <aside className="console-panel workspace-account-note">
          <h2>Signed-in account</h2>
          <strong>{user.email}</strong>
          <span className="status-pill status-ok workspace-account-role">{role ? accountRoleLabels[role] : "Staff"}</span>
        </aside>
        {application !== undefined && <MembershipStatus application={application} account />}
        <DeleteOwnAccount email={user.email} />
      </div>
    </>
  );
  const { signout } = await searchParams;
  const accountName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim() : "";
  const name = accountName || player?.profile.nickname.trim() || "Player account";
  const initials = name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
  const avatar = player?.profile.avatar_data;
  return (
    <main id="main" className={`${layout.page} player-dashboard`}>
      <SettingsBanner />
      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={styles.section} aria-labelledby="signed-in-heading">
            <h2 id="signed-in-heading">Your account</h2>
            <div className={styles.card}>
              <Link className={styles.identity} href={playerProfilePath}>
                <span className={styles.avatar} aria-hidden="true">
                  {avatar ? <img width={60} height={60} src={avatar} alt="" /> : initials}
                </span>
                <span className={styles.name}>
                  <strong>{name}</strong>
                  <span>{user.email}</span>
                </span>
                <span className="sr-only">View profile</span>
                <ChevronRight size={19} aria-hidden="true" />
              </Link>
              <PlayerProfileVisits count={visits} className={styles.visits} />
            </div>
          </section>
          {application === undefined ? (
            <section className="dashboard-feedback" role="status">
              <p id="account-membership-heading">Membership details couldn’t load.</p>
              <DashboardRetry label="Retry membership" />
            </section>
          ) : (
            <div className={styles.membership}>
              <div className={styles.membershipLabel}>
                <BadgeCheck size={19} aria-hidden="true" />
                {application ? "Membership" : "Casa Anastacia"}
              </div>
              <MembershipStatus application={application} account />
            </div>
          )}
        </div>
        <div className={styles.stack}>
          <section className={styles.section} aria-labelledby="security-settings">
            <h2 id="security-settings">Security</h2>
            <PlayerPasswordSection />
          </section>
          <section className={styles.section} aria-labelledby="account-access">
            <h2 id="account-access">Account access</h2>
            <form action={signOutPlayer} className={styles.card}>
              {signout === "failed" && <p className={styles.signOutError} role="alert">We couldn’t sign you out. Please try again.</p>}
              <PlayerSignOutButton />
            </form>
            <div className={styles.deletion}><DeleteOwnAccount email={user.email} /></div>
          </section>
        </div>
      </div>
      <nav aria-label="Venue links" className={styles.links}>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>
    </main>
  );
}
