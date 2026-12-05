import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentMembership, getSession } from "@/lib/data";
import { accountRoleLabels } from "@/lib/account-roles";
import { ChangePasswordForm } from "@/components/change-password-form";
import { DeleteOwnAccount } from "@/components/account-deletion";
import { WorkspacePageHeading } from "@/components/workspace-page-heading";
import { MembershipStatus } from "@/components/membership-status";

export const metadata: Metadata = {
  title: "Account settings",
  robots: { index: false, follow: false },
};

export default async function AccountPage() {
  const { user, staff, role } = await getSession();
  if (!user) redirect("/login?next=/account");
  const application = await getCurrentMembership(user.id);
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
  return (
    <main id="main" className="container content-page account-page player-dashboard">
      <div className="page-heading">
        <h1>Account settings</h1>
        <p>{user.email}</p>
        <Link className="text-link" href="/my-bookings">
          <ArrowLeft size={17} /> Back to my bookings
        </Link>
      </div>
      {application !== undefined && <MembershipStatus application={application} account />}
      <ChangePasswordForm />
      <DeleteOwnAccount email={user.email} />
    </main>
  );
}
