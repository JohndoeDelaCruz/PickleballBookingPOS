import { addDays } from "./booking";
import { isReportMonth, paymentMethods, reportPeriod, type PaymentMethod } from "./finance";
import type { PosBooking, Sale } from "./pos";

export const saleKinds = {
  booking: "Court bookings",
  resort: "Resort reservations",
  membership: "Memberships",
  retail: "Retail",
} satisfies Record<Sale["kind"], string>;

export type LedgerEntry = {
  amount_cents: number;
  method: PaymentMethod;
  sale: { kind: Sale["kind"] };
};

export function moneyPeriod(period: string) {
  if (isReportMonth(period)) {
    const { start, end } = reportPeriod(period);
    return { start, end };
  }
  return { start: period, end: addDays(period, 1) };
}

export function summarizeRevenue(payments: LedgerEntry[], refunds: LedgerEntry[]) {
  function totals(matches: (entry: LedgerEntry) => boolean) {
    const sum = (rows: LedgerEntry[]) => rows.reduce((value, row) => value + (matches(row) ? row.amount_cents : 0), 0);
    const received = sum(payments);
    const refunded = sum(refunds);
    return { received, refunded, net: received - refunded };
  }
  const sources = (Object.keys(saleKinds) as Sale["kind"][]).map(kind => ({
    kind, ...totals(row => row.sale.kind === kind),
  }));
  const methods = (Object.keys(paymentMethods) as PaymentMethod[]).map(method => ({
    method, ...totals(row => row.method === method),
  })).filter(row => row.received || row.refunded);
  return { sources, methods, ...totals(() => true) };
}

export type Revenue = ReturnType<typeof summarizeRevenue>;
export type FinancialSummary = {
  revenue: Omit<Revenue, "sources">;
  expenses: number;
  courtDue: number;
  resortDue: number;
  manager: boolean;
};

export function courtBalance(bookings: Pick<PosBooking, "total_amount" | "paid_amount" | "status">[]) {
  return bookings.reduce((sum, booking) => booking.status === "confirmed"
    ? sum + Math.round(Number(booking.total_amount) * 100) - Math.round(Number(booking.paid_amount) * 100)
    : sum, 0);
}
