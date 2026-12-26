import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession, getCourtInventory } from "@/lib/data";
import { reportPeriod } from "@/lib/finance";
import { readRevenue } from "@/lib/money-data";
import {
  readFinanceMonth,
  readFinanceDayNotes,
  readFinanceBookings,
} from "@/lib/finance-data";
import { FinanceDashboard } from "@/components/finance-dashboard";
import { WorkspaceRouteLoading } from "@/components/workspace-route-loading";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string; page?: string }>;
}) {
  const { user, staff, role } = await getSession();
  if (!user) redirect("/login?next=/admin/finance");
  if (!staff) redirect("/my-bookings");
  if (role !== "owner" && role !== "manager") redirect("/staff");
  const params = await searchParams;
  const period = reportPeriod(params.month, params.date);
  const page = Math.max(1, Math.min(100000, Number(params.page) || 1)) | 0;
  return <Suspense key={`${period.date}:${page}`} fallback={<WorkspaceRouteLoading />}>
    <FinanceData period={period} page={page} />
  </Suspense>;
}

async function FinanceData({ period, page }: { period: ReturnType<typeof reportPeriod>; page: number }) {
  try {
    // Keep expiration before the daily log, while unrelated reads run alongside it.
    const monthRequest = readFinanceMonth(period.month);
    const [days, notes, { bookings, count }, inventory, revenue] = await Promise.all([
      monthRequest,
      readFinanceDayNotes(period.date),
      monthRequest.then(() => readFinanceBookings(period.date, page)),
      getCourtInventory(),
      readRevenue(period.month).catch(() => null),
    ]);
    if (!days.some((day) => day.report_date === period.date))
      throw new Error("The selected day is missing from the finance report.");
    return (
      <FinanceDashboard
        courts={inventory.courts}
        key={`${period.date}:${page}`}
        period={period}
        revenue={revenue}
        days={days}
        notes={notes}
        bookings={bookings}
        count={count}
        page={page}
      />
    );
  } catch {
    return (
      <div className="error-message" role="alert">
        Finance reports couldn’t be loaded. Please refresh and try again.
      </div>
    );
  }
}
