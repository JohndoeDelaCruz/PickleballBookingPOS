"use client";

import { useWorkspace } from "@/components/workspace-context";
import { WorkspaceRouteLoading } from "@/components/workspace-route-loading";
import layout from "@/components/player-page.module.css";
import bookings from "@/components/booking-layout.module.css";
import { SettingsBanner } from "./settings-banner";

export default function LoadingSettings() {
  const workspace = useWorkspace();
  if (workspace) return <WorkspaceRouteLoading />;
  return (
    <main id="main" className={`${layout.page} player-dashboard`} aria-busy="true">
      <SettingsBanner />
      <div role="status" className={bookings.placeholders}>
        <span className="sr-only">Loading account settings…</span>
        <span aria-hidden="true" /><span aria-hidden="true" />
      </div>
    </main>
  );
}
