import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Banknote, BedDouble, CalendarDays, CreditCard, Landmark, ReceiptText, Smartphone, Users } from "lucide-react";
import { formatHour } from "@/lib/booking";
import { calendarCourts, defaultCourts } from "@/lib/courts";
import { paymentMethods } from "@/lib/finance";
import { peso, type PosBooking, type PosData, type Sale } from "@/lib/pos";
import { resortStatusLabels, resortStayTime } from "@/lib/resort";
import type { ResortDaySummary } from "@/lib/resort-data";
import { reservationsForDateHref } from "@/lib/workspace";
import { TablePagination, useTablePage } from "./table-pagination";
import styles from "./overview.module.css";

function state(b: PosBooking) {
  if (b.no_show_at) return "No-show";
  if (b.status === "confirmed") return "Confirmed";
  if (b.status === "blocked") return "Blocked";
  return b.status === "awaiting_verification" ? "Awaiting review" : "Awaiting payment";
}
const hours = (start: number, end: number) => formatHour(start) + " – " + formatHour(end);

export function OverviewSchedule({ data, date, today, demo, resortDay, calendarHref, onBookings }: {
  data: PosData; date: string; today: string; demo: boolean; resortDay?: ResortDaySummary;
  calendarHref: string; onBookings: () => void;
}) {
  const bookings = data.bookings.filter(b => b.booking_date === date && b.booking_type === "court" &&
    b.status !== "cancelled" && b.status !== "expired").sort((a, b) => a.start_hour - b.start_hour);
  const courts = calendarCourts(data.courts ?? defaultCourts, bookings);
  const sessions = demo || resortDay?.stays?.length === 0 ? data.openPlaySessions : [];
  const start = Math.min(6, ...bookings.map(b => b.start_hour), ...(sessions ?? []).map(s => s.start));
  const end = Math.max(22, ...bookings.map(b => b.start_hour + b.duration), ...(sessions ?? []).map(s => s.end));
  const position = (hour: number, duration: number) => ({
    left: (hour - start) * 100 / (end - start) + "%", width: duration * 100 / (end - start) + "%",
  });
  const anchors = [start, 10, 14, 18, end];
  const demoLink = demo ? { onClick: (event: React.MouseEvent) => { event.preventDefault(); onBookings(); } } : {};
  return <section className={styles.panel}>
    <div className={styles.panelHead}>
      <h2>{date === today ? "Today’s schedule" : "Daily schedule"}</h2>
      <Link className={styles.link} href={demo ? "/demo?tab=bookings" : calendarHref} {...demoLink}>
        Court calendar <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </div>
    {!demo && <div className={styles.stays}>
      <strong><BedDouble size={17} aria-hidden="true" />Resort stays</strong>
      <div>
        {resortDay?.stays == null ? "Couldn’t load resort availability." :
          !resortDay.stays.length ? "No stays on this date" :
          resortDay.stays.map(stay => <Link href={`/admin/resort/${stay.id}`} key={stay.id}>
            <b>{stay.customer_name}</b> · {resortStayTime(stay)} · {stay.guest_count} guests · {resortStatusLabels[stay.status]}
          </Link>)}
        {!!resortDay?.stays?.length && <p>Public court bookings are closed for this resort stay.</p>}
      </div>
      <Link className={styles.link} href="/admin/resort?status=all">All stays <ArrowUpRight size={14} aria-hidden="true" /></Link>
    </div>}
    <div className={styles.timeline}>
      <div className={styles.axis} aria-hidden="true">
        {anchors.map(hour => <span key={hour} style={{left: position(hour, 0).left}}>{formatHour(hour).replace(":00", "")}</span>)}
      </div>
      {courts.map(({ id, name }) => {
        const rows = bookings.filter(b => b.court_id === id);
        const href = (b: PosBooking) => demo ? "/demo?tab=bookings" : b.status === "blocked"
          ? `/admin?date=${date}` : reservationsForDateHref(date, b.reference);
        return <div className={styles.lane} key={id}>
          <strong><CalendarDays size={16} aria-hidden="true" />{name}</strong>
          <div className={styles.track}>
            {anchors.slice(1,-1).map(hour => <i key={hour} style={{left: position(hour, 0).left}} />)}
            {!rows.length && <span className={styles.vacant}>{!data.ready ? "Unavailable" : resortDay?.stays?.length ? "Resort guests only" : "No bookings"}</span>}
            {rows.map(b => <Link key={b.id} href={href(b)} {...demoLink} tabIndex={-1}
              className={styles.block} style={position(b.start_hour, b.duration)} data-status={state(b)}
              title={`${b.customer_name} · ${hours(b.start_hour, b.start_hour + b.duration)} · ${state(b)}`}>
              {b.customer_name}
            </Link>)}
          </div>
          {!!rows.length && <div className={styles.details}>
            {rows.map(b => <Link key={b.id} href={href(b)} {...demoLink} data-status={state(b)}>
              <b>{b.customer_name}</b><span>{hours(b.start_hour, b.start_hour + b.duration)}</span>
              <em>{state(b)}</em>
            </Link>)}
          </div>}
        </div>;
      })}
      {sessions?.map(session => <div className={styles.lane} key={session.start}>
        <strong><Users size={16} aria-hidden="true" />Open play</strong>
        <div className={styles.track}>
          {anchors.slice(1,-1).map(hour => <i key={hour} style={{left: position(hour, 0).left}} />)}
          <span className={styles.block} data-status="Open play" style={position(session.start, session.end - session.start)}>
            {session.capacity === null ? session.players : `${session.players} / ${session.capacity}`}
          </span>
        </div>
        <div className={styles.details}>
          {hours(session.start, session.end)} · {session.capacity === null ? `${session.players} reserved` : `${session.players} / ${session.capacity} players`}
        </div>
      </div>)}
      {!data.openPlaySessions && data.ready && <p className={styles.note}>Open-play schedule unavailable.</p>}
      {!courts.length && !sessions?.length && <p className={styles.note}>No courts scheduled for this date.</p>}
    </div>
  </section>;
}

function Payment({ data, sale }: { data: PosData; sale: Sale }) {
  const methods = [...new Set(data.payments.filter(p => p.sale_id === sale.id).map(p => p.method))];
  const method = methods[0];
  const Icon = methods.length !== 1 ? ReceiptText : method === "cash" ? Banknote :
    method === "gcash" ? Smartphone : method === "bank_transfer" ? Landmark : CreditCard;
  return <span className={styles.method}><Icon size={16} aria-hidden="true" />
    {methods.length > 1 ? "Mixed" : method ? paymentMethods[method] : "—"}</span>;
}

export function RecentSales({ data, date, actions, status, onViewAll }: {
  data: PosData; date: string; actions: (sale: Sale) => ReactNode; status: (sale: Sale) => string; onViewAll: () => void;
}) {
  const page = useTablePage(data.sales.length, date, 5);
  const types = { retail: "Counter sale", membership: "Membership", resort: "Resort reservation", booking: "Court booking" };
  return <section className={styles.panel} id="recent-transactions" tabIndex={-1} aria-label="Recent transactions">
    <div className={styles.panelHead}>
      <h2>Recent transactions</h2>
      <button className={styles.link} type="button" onClick={onViewAll}>View all <ArrowUpRight size={15} aria-hidden="true" /></button>
    </div>
    {data.sales.length ? <table className={styles.sales}>
      <thead><tr>{["Transaction", "Customer", "Payment", "Status", "Amount", "Actions"].map(label =>
        <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{data.sales.slice(page.start, page.end).map(s => <tr key={s.id}>
        <td><strong>{types[s.kind]}</strong><small>{s.number}</small></td>
        <td>{s.customer_name}</td>
        <td><Payment data={data} sale={s} /></td>
        <td><span className={styles.badge} data-status={status(s)}>{status(s)}</span></td>
        <td><strong>{peso(s.total_cents)}</strong>{s.paid_cents < s.total_cents &&
          <small>{peso(s.total_cents - s.paid_cents)} outstanding</small>}</td>
        <td>{actions(s)}</td>
      </tr>)}</tbody>
    </table> : <p className={styles.note}><ReceiptText size={20} aria-hidden="true" />
      {data.ready ? "No transactions for this date." : "Transactions unavailable."}</p>}
    <TablePagination {...page} label="Recent transaction pages" anchorId="recent-transactions" />
  </section>;
}
