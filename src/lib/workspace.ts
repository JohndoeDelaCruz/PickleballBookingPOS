import { paddleStackPath } from "./paddle-stack";
import { expensesPath } from "./expenses";
import { accountRolesPath } from "./account-roles";
import { membershipReviewPath } from "./membership-applications";
import { pickupOrdersPath } from "./counter-orders";

export const workspaceTabs = [
  { id: "overview", label: "Today" },
  { id: "pos", label: "Point of sale" },
  { id: "bookings", label: "Pickleball bookings" },
  { id: "inventory", label: "Inventory" },
  { id: "transactions", label: "Transactions" },
  { id: "reports", label: "Collections report" },
] as const;

export type WorkspaceTab = (typeof workspaceTabs)[number]["id"];
export type WorkspaceView = WorkspaceTab | "calendar" | "finance" | "expenses" | "settings" | "account" | "access" | "memberships" | "resort" | "paddle-stack" | "pickup-orders";
export type WorkspaceSection = "today" | "bookings" | "counter" | "reports" | "settings";

const workspaceSections = {
  overview: "today",
  resort: "bookings",
  bookings: "bookings",
  calendar: "bookings",
  "paddle-stack": "bookings",
  pos: "counter",
  "pickup-orders": "counter",
  inventory: "counter",
  memberships: "counter",
  reports: "reports",
  transactions: "reports",
  expenses: "reports",
  finance: "reports",
  settings: "settings",
  access: "settings",
  account: "settings",
} as const satisfies Record<WorkspaceView, WorkspaceSection>;

export function workspaceSection(view: WorkspaceView, mode: string | null): WorkspaceSection {
  if (view === "resort" && mode === "settings") return "settings";
  return workspaceSections[view];
}

export function isWorkspacePath(path: string) {
  return path === "/staff" || path === paddleStackPath || path === expensesPath || path === membershipReviewPath || path === pickupOrdersPath || path === "/admin" || path.startsWith("/admin/") || path === "/account";
}

export function workspaceTab(value: unknown): WorkspaceTab {
  return workspaceTabs.find((tab) => tab.id === value)?.id ?? "overview";
}

export function workspaceTabLocation(current: string, tab: WorkspaceTab, review = false) {
  const url = new URL(current);
  const params = url.searchParams;
  const previous = workspaceTab(params.get("tab"));
  if (previous === tab && (params.get("review") === "1") === review) return current;
  params.set("tab", tab);
  if (previous !== "bookings" || tab !== "bookings") {
    params.delete("scope");
    params.delete("q");
  }
  if (tab === "bookings" && review) params.set("review", "1");
  else params.delete("review");
  return url.href;
}

export function reservationsForDateHref(date: string, reference?: string) {
  const query = new URLSearchParams({ tab: "bookings", date, scope: "day" });
  if (reference) query.set("q", reference);
  return `/staff?${query}`;
}

export function workspaceView(path: string, tab?: unknown): WorkspaceView {
  if (path === "/admin/resort") return "resort";
  if (path === paddleStackPath) return "paddle-stack";
  if (path === pickupOrdersPath) return "pickup-orders";
  if (path === "/admin/settings") return "settings";
  if (path === "/admin/finance") return "finance";
  if (path === expensesPath) return "expenses";
  if (path === membershipReviewPath) return "memberships";
  if (path === accountRolesPath) return "access";
  if (path.startsWith("/admin")) return "calendar";
  if (path === "/account") return "account";
  return workspaceTab(tab);
}
