"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { formatDate } from "@/lib/booking";
import { monthLabel, paymentMethods } from "@/lib/finance";
import { courtBalance, moneyPeriod, summarizeRevenue, type FinancialSummary } from "@/lib/money";
import { dayKey, peso, type PosData } from "@/lib/pos";
import { WorkspaceSkeleton } from "./workspace-skeleton";
import styles from "./money.module.css";

function demoSummary(data: PosData, period: string): FinancialSummary {
  const { start, end } = moneyPeriod(period);
  const sales = new Map(data.sales.map(sale => [sale.id, sale]));
  const entries = (rows: PosData["payments"] | PosData["refunds"]) =>
    rows.flatMap(row => {
      const sale = sales.get(row.sale_id);
      const date = dayKey(row.created_at);
      return sale && date >= start && date < end ? [{ ...row, sale }] : [];
    });
  return {
    revenue: summarizeRevenue(entries(data.payments), entries(data.refunds)),
    courtDue: courtBalance(data.bookings.filter(b => b.booking_date >= start && b.booking_date < end)),
    expenses: 0,
    resortDue: 0,
    manager: true,
  };
}

export function FinancialOverview({ period, sample, onTransactions }: {
  period: string;
  sample?: PosData;
  onTransactions: () => void;
}) {
  const [result, setResult] = useState<FinancialSummary | null>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (sample) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/staff/financial-summary?period=${period}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const summary: FinancialSummary = await response.json();
        if (!controller.signal.aborted) setResult(summary);
      } catch {
        if (!controller.signal.aborted) setResult(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [period, sample, retry]);

  const summary = sample ? demoSummary(sample, period) : result;
  if (summary === undefined) return <WorkspaceSkeleton view="reports" heading={false} />;
  if (!summary) return <div className="error-message" role="alert">
    Couldn’t load the financial overview.{" "}
    <button type="button" className="text-link" onClick={() => {
      setResult(undefined);
      setRetry(value => value + 1);
    }}>Try again</button>
  </div>;

  const { revenue, expenses, manager, courtDue, resortDue } = summary;
  const month = period.slice(0, 7);
  const monthly = period === month;
  return <>
    <section className="console-panel" aria-labelledby="money-period">
      <div className="panel-heading">
        <h2 id="money-period">{monthly ? monthLabel(month) : formatDate(period)}</h2>
        {!monthly && <button type="button" className="overview-panel-link" onClick={onTransactions}>
          View transactions <ArrowUpRight size={15} aria-hidden="true" />
        </button>}
        {monthly && manager && !sample && <Link className="text-link" href={`/admin/finance?month=${month}&view=revenue`}>
          Revenue by source
        </Link>}
      </div>
      <dl className={styles.totals}>
        <div><dt>Payments received</dt><dd>{peso(revenue.received)}</dd></div>
        <div><dt>Refunds</dt><dd>{peso(revenue.refunded)}</dd></div>
        <div><dt>Net collections</dt><dd>{peso(revenue.net)}</dd></div>
        <div><dt>{!sample && <Link className="text-link" href={`/staff/expenses?month=${month}`}>
          {manager ? "Expenses" : "Your drawer expenses"}
        </Link>}{sample && "Expenses"}</dt><dd>{peso(expenses)}</dd></div>
      </dl>
    </section>
    <div className={styles.columns}>
      <section className="console-panel">
        <div className="panel-heading"><h2>Payment methods</h2></div>
        {revenue.methods.length ? <dl className={styles.list}>
          {revenue.methods.map(row => <div key={row.method}>
            <dt>{paymentMethods[row.method]}</dt><dd>{peso(row.net)}</dd>
          </div>)}
        </dl> : <p className="panel-empty-note">No payments or refunds in this period.</p>}
        <p className={styles.note}>Payments less refunds, grouped by the date each was recorded.</p>
      </section>
      <section className="console-panel">
        <div className="panel-heading"><h2>Outstanding balances</h2></div>
        <dl className={styles.list}>
          <div><dt>Court bookings</dt><dd>{peso(courtDue)}</dd></div>
          <div><dt>Resort reservations</dt><dd>{peso(resortDue)}</dd></div>
        </dl>
        <p className={styles.note}>Still due on confirmed bookings by play date or resort check-in date.</p>
      </section>
    </div>
  </>;
}
