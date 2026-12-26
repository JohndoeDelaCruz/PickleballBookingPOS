import { addDays } from "./booking";
import { reportFor, type PosData } from "./pos";

export type TrendPeriod = "weekly" | "monthly" | "yearly";
export type CalendarPeriod = Exclude<TrendPeriod, "weekly">;
export type TrendPoint = { day: string; net: number; retail: number; reservations: number };

// Calendar ranges use an exclusive end date, including across year boundaries.
export function calendarRange(date: string, period: CalendarPeriod) {
  if (period === "yearly") {
    const year = Number(date.slice(0, 4));
    return { start: `${year}-01-01`, end: `${year + 1}-01-01` };
  }
  const start = date.slice(0, 7) + "-01";
  return { start, end: addDays(start, 32).slice(0, 7) + "-01" };
}

// Each month starts on the 1st, then a new bucket starts every Monday.
export function chartDates(date: string, period: TrendPeriod) {
  if (period === "weekly") return Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const { start, end } = calendarRange(date, period);
  if (period === "yearly") {
    return Array.from({ length: 12 }, (_, i) => `${date.slice(0, 4)}-${String(i + 1).padStart(2, "0")}-01`);
  }
  const dates = [start];
  const weekday = new Date(start + "T00:00:00Z").getUTCDay();
  for (let day = addDays(start, 7 - ((weekday + 6) % 7)); day < end; day = addDays(day, 7)) {
    dates.push(day);
  }
  return dates;
}

type TrendRecords = {
  payments: { created_at: string; amount_cents: number }[];
  refunds: { created_at: string; amount_cents: number }[];
  sales: { created_at: string; total_cents: number }[];
  bookings: { booking_date: string }[];
};

const manilaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit",
});

// Only retail sales and confirmed reservations enter this calculation.
export function calendarTrends(date: string, period: CalendarPeriod, records: TrendRecords): TrendPoint[] {
  const { start, end } = calendarRange(date, period);
  const points = chartDates(date, period).map(day => ({ day, net: 0, retail: 0, reservations: 0 }));
  function add(day: string, key: "net" | "retail" | "reservations", amount: number) {
    if (day < start || day >= end) return;
    const point = points.findLast(entry => entry.day <= day);
    if (point) point[key] += amount;
  }
  for (const row of records.payments) add(manilaDate.format(new Date(row.created_at)), "net", row.amount_cents);
  for (const row of records.refunds) add(manilaDate.format(new Date(row.created_at)), "net", -row.amount_cents);
  for (const row of records.sales) add(manilaDate.format(new Date(row.created_at)), "retail", row.total_cents);
  for (const row of records.bookings) add(row.booking_date, "reservations", 1);
  return points;
}

export function overviewWeek(data: PosData, date: string, demo: boolean) {
  const trends = data.overviewTrends;
  if (!data.ready) return null;
  if (!demo && (!trends || ![trends.net, trends.retail, trends.reservations].every(
    series => Array.isArray(series) && series.length === 7 && series.every(Number.isFinite)
  ))) return null;

  return chartDates(date, "weekly").map((day, index) => {
    if (trends && !demo) {
      return { day, net: trends.net[index], retail: trends.retail[index], reservations: trends.reservations[index] };
    }
    // The client preview keeps its transactions in memory instead of using the trends RPC.
    const { net, retail } = reportFor(data, day);
    const reservations = data.bookings.filter(b => b.booking_date === day && b.status === "confirmed").length;
    return { day, net, retail, reservations };
  });
}

// All amounts stay in centavos. Refunds can put net collections below zero.
export function collectionScale(values: number[]) {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const target = Math.max(1, (high - low) / 3);
  const unit = 10 ** Math.floor(Math.log10(target));
  const step = Math.ceil(([1, 2, 2.5, 5, 10].find(n => n * unit >= target) ?? 10) * unit);
  const min = Math.floor(low / step) * step;
  const max = low === high ? step : Math.ceil(high / step) * step;
  return {
    ticks: Array.from({ length: (max - min) / step + 1 }, (_, i) => max - i * step),
    y: (value: number) => 100 * (max - value) / (max - min),
  };
}
