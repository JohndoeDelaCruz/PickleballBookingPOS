import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/data";
import { getPosData } from "@/lib/pos-data";
import { dayKey } from "@/lib/pos";
import { isValidDate } from "@/lib/booking";
import { ClubConsole } from "@/components/club-console";
import { workspaceTab } from "@/lib/workspace";
import { getRegisterDay } from "@/lib/register-data";
import { getResortDaySummary } from "@/lib/resort-data";
export const metadata: Metadata = {
  title: "Venue management",
  robots: { index: false, follow: false },
};
export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; tab?: string }>;
}) {
  const { user, staff, role, verificationUnavailable } = await getSession();
  if (verificationUnavailable) throw new Error("Unable to verify the staff session. Try again in a moment.");
  if (!user) redirect("/login?next=/staff");
  if (!staff) redirect("/my-bookings");
  const p = await searchParams;
  const reportDate = isValidDate(p.date) && p.date >= "2000-01-01" && p.date <= "2100-12-31" ? p.date : null;
  const date = reportDate ?? dayKey();
  const manager = role === "owner" || role === "manager";
  const tab = workspaceTab(p.tab);
  const [data, register, resortDay] = await Promise.all([
    getPosData(date, role),
    tab === "pos" ? getRegisterDay(date) : null,
    getResortDaySummary(date, manager),
  ]);
  return <ClubConsole initial={data} initialDate={date} initialTab={tab} register={register} resortDay={resortDay} followToday={!reportDate}
    firstName={typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name.trim().split(/\s+/)[0] : undefined}
    operator={user.email ?? "Signed-in staff"} canAssign={manager} />;
}
