"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  CalendarDays, ChartNoAxesCombined, Sun, Settings2, ShoppingBasket, type LucideIcon,
} from "lucide-react";
import { accountRolesPath } from "@/lib/account-roles";
import { pickupOrdersPath } from "@/lib/counter-orders";
import { expensesPath } from "@/lib/expenses";
import { membershipReviewPath } from "@/lib/membership-applications";
import { paddleStackPath } from "@/lib/paddle-stack";
import {
  workspaceSection, workspaceTabs, workspaceView, type WorkspaceSection, type WorkspaceTab, type WorkspaceView,
} from "@/lib/workspace";
import { DashboardLink } from "./dashboard-link";

type Destination = {
  label: string;
  view: WorkspaceView;
  href: string;
  tab?: WorkspaceTab;
  mode?: string;
  requires?: "manager" | "access";
};

function consoleDestination(tab: WorkspaceTab, label: string): Destination {
  return { label, view: tab, href: `/staff?tab=${tab}`, tab };
}

const sections: { id: WorkspaceSection; label: string; icon: LucideIcon; pages: Destination[] }[] = [
  { id: "today", label: "Today", icon: Sun, pages: [
    consoleDestination("overview", "Today"),
  ] },
  { id: "bookings", label: "Bookings", icon: CalendarDays, pages: [
    { label: "Resort stays", view: "resort", href: "/admin/resort" },
    consoleDestination("bookings", "Pickleball bookings"),
    { label: "Court calendar", view: "calendar", href: "/admin" },
    { label: "Paddle Stack", view: "paddle-stack", href: paddleStackPath },
  ] },
  { id: "counter", label: "Counter", icon: ShoppingBasket, pages: [
    consoleDestination("pos", "Point of sale"),
    { label: "Pickup orders", view: "pickup-orders", href: pickupOrdersPath },
    consoleDestination("inventory", "Inventory"),
    { label: "Memberships", view: "memberships", href: membershipReviewPath },
  ] },
  { id: "reports", label: "Reports", icon: ChartNoAxesCombined, pages: [
    consoleDestination("reports", "Collections"),
    consoleDestination("transactions", "Transactions"),
    { label: "Expenses", view: "expenses", href: expensesPath },
    { label: "Booking finance", view: "finance", href: "/admin/finance", requires: "manager" },
  ] },
  { id: "settings", label: "Settings", icon: Settings2, pages: [
    { label: "Venue settings", view: "settings", href: "/admin/settings", requires: "manager" },
    { label: "Resort packages", view: "resort", href: "/admin/resort?view=settings", mode: "settings", requires: "access" },
    { label: "Staff access", view: "access", href: accountRolesPath, requires: "access" },
    { label: "My account", view: "account", href: "/account" },
  ] },
];

type NavigationProps = {
  activeTab?: WorkspaceTab;
  onSelect?: (tab: WorkspaceTab) => void;
  onNavigate: () => void;
  manager?: boolean;
  canManageAccess?: boolean;
  demo?: boolean;
  pendingCount?: number;
  contextual?: boolean;
};

export function WorkspaceNavigation({
  activeTab, onSelect, onNavigate, manager = true, canManageAccess = false, pendingCount = 0,
  demo = false, contextual = false,
}: NavigationProps) {
  const pathname = usePathname();
  const params = useSearchParams();
  const view = demo ? activeTab ?? "overview" : workspaceView(pathname, params.get("tab"));
  const mode = view === "resort" && params.get("view") === "settings" && !canManageAccess ? null : params.get("view");
  const currentSection = workspaceSection(view, mode);
  const date = params.get("date");

  const visible = (page: Destination) =>
    page.requires === "manager" ? manager : page.requires === "access" ? canManageAccess : true;

  function pageLink(page: Destination, Icon?: LucideIcon, sectionLabel?: string, sectionSelected = false, count = 0) {
    const name = sectionLabel ?? page.label;
    const isCurrent = page.view === view && (view !== "resort" || (page.mode === "settings") === (mode === "settings"));
    const selected = isCurrent || sectionSelected;
    const props = {
      className: selected ? "selected" : undefined,
      "aria-current": isCurrent ? "page" as const : sectionSelected ? "true" as const : undefined,
      "aria-label": count > 0 ? `${name}, ${count} payments to review` : name,
      title: name,
    };
    const content = <>
      {Icon && <Icon size={19} aria-hidden="true" />}
      <span className={contextual ? undefined : "management-label"}>{name}</span>
      {count > 0 && <span className="nav-count" aria-hidden="true">{count}</span>}
    </>;
    const resetDay = !demo && page.tab === "overview" && Boolean(date);
    if (page.tab && onSelect && !resetDay) {
      const tab = page.tab;
      return <button key={page.href} type="button" {...props} onClick={() => onSelect(tab)}>{content}</button>;
    }
    const href = date && !resetDay && (page.tab || page.view === "calendar")
      ? `${page.href}${page.tab ? "&" : "?"}${new URLSearchParams({ date })}`
      : page.href;
    return (
      <DashboardLink key={page.href} href={href} {...props} onNavigate={onNavigate}
        eager={page.view === "settings" && !contextual}
        prefetchOnIntent={page.view === "settings" || page.view === "access" || page.view === "account"}>
        {content}
      </DashboardLink>
    );
  }

  if (demo) {
    return <nav aria-label="Demo workspace">
      {workspaceTabs.map(({ id, label }) => {
        const section = sections.find(({ id: sectionId }) => sectionId === workspaceSection(id, null))!;
        return pageLink(consoleDestination(id, label), section.icon);
      })}
    </nav>;
  }

  if (contextual) {
    const section = sections.find(({ id }) => id === currentSection)!;
    const pages = section.pages.filter(visible);
    if (pages.length < 2) return null;
    return <nav className="workspace-section-nav" aria-label={`${section.label} pages`}>
      {pages.map((page) => pageLink(page))}
    </nav>;
  }

  return <nav className="management-primary-nav" aria-label="Manage venue">
    {sections.map(({ id, label, icon, pages }) =>
      pageLink(pages.find(visible)!, icon, label, currentSection === id, id === "bookings" ? pendingCount : 0))}
  </nav>;
}
