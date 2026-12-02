import { Suspense, type ReactNode } from "react";
import { getCourtInventory, getSession, getVenueName, getWorkspaceRole } from "@/lib/data";
import { activeCourts } from "@/lib/courts";
import { WorkspaceShell } from "@/components/workspace-shell";
import { WorkspaceRouteLoading } from "@/components/workspace-route-loading";

export default async function ManagementLayout({ children }: { children: ReactNode }) {
  const [{ staff }, venueName] = await Promise.all([getSession(), getVenueName()]);
  // Customer account pages keep their public layout; each page still checks access.
  if (!staff) return children;
  return (
    <Suspense fallback={<WorkspaceShell venueName={venueName} roleLoading><WorkspaceRouteLoading /></WorkspaceShell>}>
      <AuthorizedWorkspace venueName={venueName}>{children}</AuthorizedWorkspace>
    </Suspense>
  );
}

async function AuthorizedWorkspace({ children, venueName }: { children: ReactNode; venueName: string }) {
  const [role, inventory] = await Promise.all([getWorkspaceRole(), getCourtInventory()]);
  return (
    <WorkspaceShell venueName={venueName} role={role} courtCount={activeCourts(inventory.courts).length} totalCourtCount={inventory.courts.length}>
      {children}
    </WorkspaceShell>
  );
}
