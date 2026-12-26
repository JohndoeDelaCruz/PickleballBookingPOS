"use client";

import { useEffect, useMemo, useRef } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarCheck2, Clock3, ShoppingBag, Wallet } from "lucide-react";
import { peso, reportFor, type PosData } from "@/lib/pos";
import { overviewWeek } from "@/lib/overview-trends";
import { addDays } from "@/lib/booking";
import styles from "./overview.module.css";

function Amount({ value, currency }: { value: number; currency: boolean }) {
  const node = useRef<HTMLSpanElement>(null);
  const format = currency ? peso : (amount: number) => amount.toLocaleString("en-PH");
  const text = format(value);
  useEffect(() => {
    const element = node.current;
    if (!element || !value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 480));
      const amount = Math.round(value * (1 - (1 - t) ** 4));
      element.textContent = currency ? peso(amount) : amount.toLocaleString("en-PH");
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [currency, value]);
  return <strong className={styles.amount} data-long={text.length > 11}>
    <span aria-hidden="true" ref={node}>{text}</span><span className={styles.srOnly}>{text}</span>
  </strong>;
}

function Comparison({ value, previous }: { value: number; previous: number }) {
  if (value === previous) return <>Same as prior day</>;
  if (previous <= 0) return <>{value > previous ? "Up" : "Down"} from prior day</>;
  const percent = Math.abs(100 * (value - previous) / previous);
  const Direction = value > previous ? ArrowUpRight : ArrowDownRight;
  return <><b data-up={value > previous}><Direction size={14} aria-hidden="true" />
    <span className={styles.srOnly}>{value > previous ? "Up" : "Down"}</span>
    {percent < 0.1 ? "<0.1" : Number(percent.toFixed(1)).toLocaleString("en-PH")}%</b> vs prior day</>;
}

export function DailyCards({ data, date, demo }: { data: PosData; date: string; demo: boolean }) {
  const week = useMemo(() => overviewWeek(data, date, demo), [data, date, demo]);
  const metrics = reportFor(data, date);
  const confirmed = data.bookings.filter(b => b.status === "confirmed");
  const balances = demo ? Array.from({ length: 31 }, (_, i) => {
    const day = addDays(date, i);
    return confirmed.filter(b => b.booking_date === day)
      .reduce((sum, b) => sum + Math.round((b.total_amount - b.paid_amount) * 100), 0);
  }) : data.overviewTrends?.balances;
  const cards = [
    { title: "Net collections", icon: Wallet, value: metrics.net, trend: week?.map(d => d.net), hint: "Payments less refunds" },
    { title: "Court reservations", icon: CalendarCheck2, value: confirmed.filter(b => b.booking_date === date).length, trend: week?.map(d => d.reservations), hint: "Confirmed on this date" },
    { title: "Retail sales", icon: ShoppingBag, value: metrics.retail, trend: week?.map(d => d.retail), hint: "Counter sales" },
    { title: "Court balances", icon: Clock3, value: demo ? balances!.reduce((sum, v) => sum + v, 0) : metrics.due, trend: balances, hint: "Due over 30 days" },
  ];
  return <section className={styles.cards} aria-label="Daily summary">
    {cards.map(({ title, icon: Icon, value, trend, hint }, index) =>
      <article className={styles.card} key={title}>
        <h2><span><Icon size={17} aria-hidden="true" /></span>{title}</h2>
        {data.ready ? <Amount key={date} value={value} currency={index !== 1} /> : <strong className={styles.amount}>—</strong>}
        <div className={styles.foot}>
          <span>{!data.ready ? "Unavailable" : index < 3 && trend?.length === 7
            ? <Comparison value={value} previous={trend[5]} /> : hint}</span>
          {data.ready && trend && trend.length > 1 && <Sparkline values={trend}
            label={index === 3 ? "Court balances by play date through 30 days ahead" : title + " over seven days"} />}
        </div>
      </article>)}
  </section>;
}

function Sparkline({ values, label }: { values: number[]; label: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((value, i) => [
    3 + (i * 94) / (values.length - 1),
    max === min ? 18 : 30 - ((value - min) * 24) / (max - min),
  ]);
  const path = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const [lastX, lastY] = points[points.length - 1];
  return <svg className={styles.spark} viewBox="0 0 100 36" role="img" aria-label={label}>
    <title>{label}</title>
    <path opacity=".12" d={`M3,34 L${path.replaceAll(" ", " L")} L97,34 Z`} fill="currentColor" />
    <polyline points={path} fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx={lastX} cy={lastY} r="3" fill="currentColor" />
  </svg>;
}
