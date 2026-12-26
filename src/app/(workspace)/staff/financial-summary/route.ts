import { isValidDate } from "@/lib/booking";
import { getSession } from "@/lib/data";
import { isReportMonth } from "@/lib/finance";
import { readFinancialSummary } from "@/lib/money-data";

export async function GET(request: Request) {
  const { user, staff, role } = await getSession();
  if (!user || !staff) return new Response(null, { status: user ? 403 : 401 });
  const period = new URL(request.url).searchParams.get("period") ?? "";
  if (!isReportMonth(period.slice(0, 7)) || (period.length !== 7 && !isValidDate(period))) {
    return new Response(null, { status: 400 });
  }
  try {
    const summary = await readFinancialSummary(period, role === "owner" || role === "manager");
    return Response.json(summary, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
