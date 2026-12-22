"use client";

import { useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ManagementSidebar } from "./management-sidebar";
import { WorkspaceNavigation } from "./workspace-navigation";
import { WorkspaceMenuButton } from "./workspace-menu-button";
import { Brand } from "./brand";
import { WorkspaceContext } from "./workspace-context";
import { workspaceTabLocation, type WorkspaceTab } from "@/lib/workspace";
import { CashierAccessCheck } from "./cashier-access-check";
import type { WorkspaceRole } from "@/lib/session-access";

export function WorkspaceShell({ children, venueName, role, roleLoading = false, courtCount, totalCourtCount }: {
  children: ReactNode; venueName: string; role?: WorkspaceRole; roleLoading?: boolean; courtCount?: number; totalCourtCount?: number;
}) {
  const [mobile, setMobile] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const path = usePathname();
  const consolePage = path === "/staff";
  const context = useMemo(() => ({ venueName, courtCount, totalCourtCount, setPendingCount }), [venueName, courtCount, totalCourtCount]);
  const navigation = {
    manager: !roleLoading && role !== "cashier",
    canManageAccess: role === "owner" || role === "manager",
    onNavigate: () => setMobile(false),
    onSelect: consolePage ? selectTab : undefined,
  };
  function selectTab(next: WorkspaceTab) {
    const current = window.location.href;
    const destination = workspaceTabLocation(current, next);
    if (destination !== current) window.history.pushState(null, "", destination);
    setMobile(false);
  }
  return (
    <WorkspaceContext.Provider value={context}>
      <main id="main" className="club-app workspace-app">
        {role === "cashier" && <CashierAccessCheck />}
        <ManagementSidebar venueName={venueName} mobileOpen={mobile} onMobileClose={() => setMobile(false)} role={role}>
          <WorkspaceNavigation {...navigation} pendingCount={pendingCount} />
        </ManagementSidebar>
        <div className="club-main">
          <div className="mobile-workspace">
            <div>
              <Brand venueName={venueName} compact />
              <WorkspaceMenuButton menuOpen={mobile} onMenuOpen={() => setMobile(true)} />
            </div>
            <WorkspaceNavigation {...navigation} pendingCount={pendingCount} />
          </div>
          <WorkspaceNavigation {...navigation} contextual />
          <div className={consolePage ? "workspace-console-page" : "console-content workspace-content"}>{children}</div>
        </div>
      </main>
    </WorkspaceContext.Provider>
  );
}
