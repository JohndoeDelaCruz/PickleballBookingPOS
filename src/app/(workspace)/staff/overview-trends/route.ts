import { isValidDate } from "@/lib/booking";
import { getSession } from "@/lib/data";
import { calendarRange, calendarTrends, chartDates } from "@/lib/overview-trends";
import { readPosRows } from "@/lib/pos-data";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { user, staff, role } = await getSession();
  if (!user || !staff) return new Response(null, { status: user ? 403 : 401 });
  const params = new URL(request.url).searchParams;
  const date = params.get("date") ?? "";
  const period = params.get("period");
  if (!isValidDate(date) || date < "2000-01-01" || date > "2100-12-31" ||
      (period !== "monthly" && period !== "yearly")) return new Response(null, { status: 400 });

  try {
    const db = await createClient();
    const { start, end } = calendarRange(date, period);
    const fromTime = start + "T00:00:00+08:00";
    const toTime = end + "T00:00:00+08:00";
    const ledger = (table: "pos_payments" | "pos_refunds") =>
      readPosRows<{ created_at: string; amount_cents: number }>((from, to) => db.from(table)
        .select("created_at,amount_cents").gte("created_at", fromTime).lt("created_at", toTime)
        .order("created_at").order("id").range(from, to));

    type Booking = { booking_date: string };
    async function confirmedBookings() {
      if (role === "manager" || role === "owner") {
        return readPosRows<Booking>((from, to) => db.from("bookings").select("booking_date")
          .eq("status", "confirmed").gte("booking_date", start).lt("booking_date", end)
          .order("booking_date").order("id").range(from, to));
      }
      // Cashiers use the existing staff RPC. Its 31-day window can extend into the next month.
      const months = period === "yearly" ? chartDates(date, "yearly") : [start];
      const readMonth = (month: string) => readPosRows<Booking>(async (from, to) => {
        const { data, error } = await db.rpc("pos_reservations", { p_date: month })
          .select("booking_date").eq("status", "confirmed").lt("booking_date", calendarRange(month, "monthly").end)
          .order("booking_date").order("id").range(from, to);
        if (!error && !Array.isArray(data)) throw new Error("Unexpected reservation rows");
        return { data: Array.isArray(data) ? data : null, error };
      });
      const rows: Booking[] = [];
      for (let i = 0; i < months.length; i += 3) {
        const quarter = await Promise.all(months.slice(i, i + 3).map(readMonth));
        for (const result of quarter) {
          if (result.error) return result;
          rows.push(...result.data);
        }
      }
      return { data: rows, error: null };
    }

    const [payments, refunds, sales, bookings] = await Promise.all([
      ledger("pos_payments"), ledger("pos_refunds"),
      readPosRows<{ created_at: string; total_cents: number }>((from, to) => db.from("pos_sales")
        .select("created_at,total_cents").eq("kind", "retail")
        .gte("created_at", fromTime).lt("created_at", toTime)
        .order("created_at").order("id").range(from, to)),
      confirmedBookings(),
    ]);
    if (payments.error || refunds.error || sales.error || bookings.error) throw new Error("Trends unavailable");
    return Response.json(calendarTrends(date, period, {
      payments: payments.data, refunds: refunds.data, sales: sales.data, bookings: bookings.data,
    }), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
