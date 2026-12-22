import { ArrowUpRight } from "lucide-react";
import { resortStatusLabels, resortStayTime, type ResortDay } from "@/lib/resort";
import { DashboardLink } from "./dashboard-link";

export function TodayResort({ stays }: { stays: ResortDay["stays"] }) {
  return (
    <section className="console-panel">
      <div className="panel-heading">
        <h2>Resort stays</h2>
        <DashboardLink href="/admin/resort" className="overview-panel-link" prefetchOnIntent={false}>
          All stays <ArrowUpRight size={15} aria-hidden="true" />
        </DashboardLink>
      </div>
      {stays === null ? <p className="overview-schedule-note">Resort schedule couldn’t load.</p>
        : stays.length === 0 ? <p className="overview-schedule-note">No stays scheduled for this date.</p>
        : <ul className="today-resort-stays">
          {stays.map((stay) => <li key={stay.id}>
            <div>
              <strong>{stay.customer_name}</strong>
              <small>{resortStayTime(stay)} · {stay.guest_count} {stay.guest_count === 1 ? "guest" : "guests"}</small>
              <small>{stay.reference} · {resortStatusLabels[stay.status]}</small>
            </div>
            <DashboardLink className="overview-panel-link" href={stay.status === "confirmed"
              ? `/resort/reservations/${stay.id}`
              : `/admin/resort?q=${encodeURIComponent(stay.reference)}`}
              prefetchOnIntent={false} aria-label={stay.status === "confirmed" ? `Guest courts for ${stay.reference}` : `Review ${stay.reference}`}>
              {stay.status === "confirmed" ? "Guest courts" : "View stay"} <ArrowUpRight size={15} aria-hidden="true" />
            </DashboardLink>
          </li>)}
        </ul>}
    </section>
  );
}
