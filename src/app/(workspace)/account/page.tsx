import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { getCurrentMembership, getSession } from "@/lib/data";
import { accountRoleLabels } from "@/lib/account-roles";
import { ChangePasswordForm } from "@/components/change-password-form";
import { DeleteOwnAccount } from "@/components/account-deletion";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { MembershipStatus } from "@/components/membership-status";
import { PlayerProfileVisits } from "@/components/player-profile-visits";
import app from "@/components/player-app.module.css";
import { getPlayerProfileVisitCount } from "@/lib/player-data";
import { signOutPlayer } from "./actions";
import { PlayerSignOutButton } from "./player-sign-out-button";
import { PlayerPasswordSection } from "./player-password-section";
import styles from "@/components/player.module.css";

export const metadata: Metadata = {
  title: "Account settings",
  robots: { index: false, follow: false },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ signout?: string }> }) {
  const { user, staff, role } = await getSession();
  if (!user) redirect("/login?next=/account");
  const [application, visits] = await Promise.all([
    getCurrentMembership(user.id), staff ? null : getPlayerProfileVisitCount(),
  ]);
  if (staff) return (
    <>
      <WorkspacePageHeading title="Account settings" />
      <div className="workspace-account-grid">
        <aside className="console-panel workspace-account-note">
          <span className="workspace-account-avatar"><UserRound size={25} aria-hidden="true" /></span>
          <div>
            <h2>Signed-in account</h2>
            <strong>{user.email}</strong>
            <span className="status-pill status-ok workspace-account-role">{role ? accountRoleLabels[role] : "Staff"}</span>
          </div>
        </aside>
        <ChangePasswordForm />
        {application !== undefined && <MembershipStatus application={application} account />}
        <DeleteOwnAccount email={user.email} />
      </div>
    </>
  );
  const { signout } = await searchParams;
  const name = typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim();
  return (
    <main id="main" className={`${app.page} ${styles.settingsPage} player-dashboard`}>
      <header className={app.header}>
        <h1>Settings</h1>
      </header>
      <div className={styles.settingsLayout}>
        <div className={styles.settingsGroup}>
          <section className={`${app.card} ${styles.settingsAccount}`} aria-labelledby="signed-in-heading">
            <span className={app.iconTile}><UserRound size={21} aria-hidden="true" /></span>
            <div className={styles.settingsIdentity}>
              <h2 id="signed-in-heading">{name || "Player account"}</h2>
              <p>{user.email}</p>
            </div>
          </section>
          <PlayerProfileVisits count={visits} />
          {application !== undefined && (
            <div className={styles.settingsMembership}><MembershipStatus application={application} account /></div>
          )}
        </div>
        <div className={styles.settingsGroup}>
          <section className={app.group} aria-labelledby="security-settings">
            <header className={app.groupHeading}><h2 id="security-settings">Security</h2></header>
            <PlayerPasswordSection />
          </section>
          <section className={app.group} aria-labelledby="account-access">
            <header className={app.groupHeading}><h2 id="account-access">Account access</h2></header>
            <form action={signOutPlayer} className={app.card}>
              {signout === "failed" && <p className="error-message" role="alert">We couldn’t sign you out. Please try again.</p>}
              <PlayerSignOutButton />
            </form>
            <div className={styles.settingsDelete}><DeleteOwnAccount email={user.email} /></div>
          </section>
        </div>
      </div>
      <nav aria-label="Venue links" className={app.groupHeading}>
        <Link href="/" className={app.quietAction}>Visit website</Link>
        <Link href="/privacy" className={app.quietAction}>Privacy</Link>
        <Link href="/terms" className={app.quietAction}>Terms</Link>
      </nav>
    </main>
  );
}
