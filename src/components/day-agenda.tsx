import { ArrowUpRight, ChevronRight, Plus } from "lucide-react";
import { useAnimatedModal } from "./use-animated-modal";
import { Modal } from "./modal";
import { DashboardLink } from "./dashboard-link";
import { formatDate, formatHour, localDate, addDays } from "@/lib/booking";
import { courtName } from "@/lib/courts";
import type { PosBooking, PosData } from "@/lib/pos";
import { resortStatusLabels, resortStayTime, type ResortDay } from "@/lib/resort";
import { reservationsForDateHref } from "@/lib/workspace";

type AgendaItem = {
  key: string;
  hour: number;
  title: string;
  detail: string;
  status: string;
  href: string;
  pending?: boolean;
};

function stayHref(stay: NonNullable<ResortDay["stays"]>[number]) {
  return stay.status === "confirmed" ? `/resort/reservations/${stay.id}`
    : `/admin/resort?q=${encodeURIComponent(stay.reference)}`;
}

export function NewBooking({ date, resortDay, disabled }: { date: string; resortDay?: ResortDay; disabled: boolean }) {
  const [open, setOpen, closing] = useAnimatedModal<true>();
  const stays = resortDay?.stays;
  return <>
    <button className="console-button primary" type="button" disabled={disabled} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Plus size={17} aria-hidden="true" /> New booking
    </button>
    {open && <Modal title="New booking" onClose={() => setOpen(null)} closing={closing}>
      <div className="booking-choices">
        <p>{formatDate(date)}</p>
        <DashboardLink href={`/admin/resort?view=new&date=${date}`} prefetchOnIntent={false}>
          Resort stay <ChevronRight size={16} aria-hidden="true" />
        </DashboardLink>
        {stays?.length ? <>
          <p>Public play is closed for this date. Choose a stay to manage guest court time.</p>
          {stays.map(stay => <DashboardLink key={stay.id} href={stayHref(stay)} prefetchOnIntent={false}>
            {stay.customer_name} · {resortStatusLabels[stay.status]} <ChevronRight size={16} aria-hidden="true" />
          </DashboardLink>)}
        </> : <DashboardLink href={`/admin?date=${date}${stays ? "&new=1" : ""}`} prefetchOnIntent={false}>
          {stays ? "Court or open play" : "Check court calendar"} <ChevronRight size={16} aria-hidden="true" />
        </DashboardLink>}
      </div>
    </Modal>}
  </>;
}

export function DayAgenda({ date, resortDay, bookings, data, demo, onDemoBookings }: {
  date: string;
  resortDay?: ResortDay;
  bookings: PosBooking[];
  data: PosData;
  demo: boolean;
  onDemoBookings: () => void;
}) {
  const stays = resortDay?.stays;
  const today = localDate();
  const calendar = date >= addDays(today, -365) && date <= addDays(today, 30) ? `/admin?date=${date}` : "/admin";
  const events: AgendaItem[] = [];
  for (const stay of stays ?? []) {
    const overnight = stay.start_at.slice(0, 10) < date;
    events.push({
      key: stay.id,
      hour: overnight ? -1 : Number(stay.start_at.slice(11, 13)),
      title: stay.customer_name,
      detail: `Resort · ${stay.guest_count} ${stay.guest_count === 1 ? "guest" : "guests"} · ${resortStayTime(stay)}`,
      status: resortStatusLabels[stay.status],
      pending: stay.status !== "confirmed",
      href: stayHref(stay),
    });
  }
  for (const b of bookings) {
    if (b.booking_type !== "court" || b.status === "cancelled" || b.status === "expired") continue;
    events.push({
      key: b.id,
      hour: b.start_hour,
      title: b.customer_name,
      detail: `${courtName(data.courts, b.court_id)} · Until ${formatHour(b.start_hour + b.duration)}`,
      status: b.no_show_at ? "No-show" : b.status === "blocked" ? "Blocked" : b.status === "confirmed" ? "Confirmed"
        : b.status === "awaiting_verification" ? "Payment review" : "Awaiting payment",
      pending: b.status.startsWith("awaiting"),
      href: b.status === "blocked" ? calendar : reservationsForDateHref(date, b.reference),
    });
  }
  if (demo || stays?.length === 0) {
    for (const { start, end, players, capacity } of data.openPlaySessions ?? []) {
      events.push({
        key: `open-${start}-${end}`,
        hour: start,
        title: "Open play",
        detail: `Until ${formatHour(end)}`,
        status: capacity === null ? `${players} reserved` : `${players} of ${capacity} players`,
        href: calendar,
      });
    }
  }
  events.sort((first, second) => first.hour - second.hour);

  return <section className="day-agenda">
    <div className="desk-heading">
      <h2>Schedule</h2>
      {demo ? <button onClick={onDemoBookings}>Reservations</button> : <div>
        <DashboardLink href="/admin/resort" prefetchOnIntent={false}>All stays</DashboardLink>
        <DashboardLink href={calendar} prefetchOnIntent={false}>{calendar === "/admin" ? "Today’s calendar" : "Court calendar"} <ArrowUpRight size={15} aria-hidden="true" /></DashboardLink>
      </div>}
    </div>
    {!demo && !stays && <p className="desk-note" role="status">Resort availability couldn’t load. Check the court calendar before booking.</p>}
    {Boolean(stays?.length) && <p className="private-day">Reserved for resort guests · Public court bookings are closed all day.</p>}
    {!data.ready ? <p className="desk-note">Court bookings unavailable.</p>
      : !demo && stays?.length === 0 && !data.openPlaySessions && <p className="desk-note">Open-play schedule unavailable.</p>}
    {!events.length && data.ready && (demo || (stays && data.openPlaySessions)) && <p className="desk-note">No reservations for this date.</p>}
    <ol className="agenda-list">
      {events.map(item => {
        const content = <>
          <span className="agenda-time">{item.hour < 0 ? "In house" : formatHour(item.hour)}</span>
          <span className="agenda-info" data-pending={item.pending || undefined}>
            <strong>{item.title}</strong>
            <span>{item.detail}</span>
            <span>{item.status}</span>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </>;
        return <li key={item.key}>
          {demo ? <button type="button" onClick={onDemoBookings}>{content}</button>
            : <DashboardLink href={item.href} prefetch={false}>{content}</DashboardLink>}
        </li>;
      })}
    </ol>
  </section>;
}
