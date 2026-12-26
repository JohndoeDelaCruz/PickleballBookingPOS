import "server-only";
import { createClient } from "./supabase/server";
import { readPosRows } from "./pos-data";
import { courtBalance, moneyPeriod, summarizeRevenue, type FinancialSummary, type LedgerEntry } from "./money";
import type { PosBooking } from "./pos";

type BalanceRow = Pick<PosBooking, "total_amount" | "paid_amount" | "status">;

export async function readRevenue(period: string) {
  const db = await createClient();
  const { start, end } = moneyPeriod(period);
  // A balance or refund can belong to a sale opened in an earlier month.
  const readEntries = (table: "pos_payments" | "pos_refunds") =>
    readPosRows<LedgerEntry>((from, to) => db.from(table)
      .select("amount_cents,method,sale:pos_sales(kind)")
      .gte("created_at", `${start}T00:00:00+08:00`)
      .lt("created_at", `${end}T00:00:00+08:00`)
      .order("created_at").order("id").range(from, to)
      .overrideTypes<LedgerEntry[], { merge: false }>());
  const [payments, refunds] = await Promise.all([readEntries("pos_payments"), readEntries("pos_refunds")]);
  if (payments.error || refunds.error) throw new Error("Unable to load ledger entries.");
  return summarizeRevenue(payments.data, refunds.data);
}

export async function readFinancialSummary(period: string, manager: boolean): Promise<FinancialSummary> {
  const db = await createClient();
  const { start, end } = moneyPeriod(period);
  // The reservation RPC covers the start date and the following 30 days.
  const [revenue, expenses, bookings, stays] = await Promise.all([
    readRevenue(period),
    readPosRows<{ amount_cents: number }>((from, to) => db.from("pos_expenses")
      .select("amount_cents").is("voided_at", null)
      .gte("expense_date", start).lt("expense_date", end)
      .order("expense_date").order("id").range(from, to)),
    readPosRows<BalanceRow>((from, to) =>
      db.rpc("pos_reservations", { p_date: start })
        .eq("status", "confirmed").lt("booking_date", end).order("id").range(from, to)),
    readPosRows<{ total_cents: number; paid_cents: number }>((from, to) => db.from("resort_bookings")
      .select("total_cents,paid_cents").eq("status", "confirmed")
      .gte("start_at", start).lt("start_at", end).order("start_at").order("id").range(from, to)),
  ]);
  if (expenses.error || bookings.error || stays.error) throw new Error("Unable to load expenses and balances.");
  return {
    revenue: { received: revenue.received, refunded: revenue.refunded, net: revenue.net, methods: revenue.methods },
    manager,
    expenses: expenses.data.reduce((sum, row) => sum + row.amount_cents, 0),
    courtDue: courtBalance(bookings.data),
    resortDue: stays.data.reduce((sum, row) => sum + row.total_cents - row.paid_cents, 0),
  };
}
