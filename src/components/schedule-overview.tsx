import Link from "next/link";
import { ArrowUpRight, CalendarDays, Users } from "lucide-react";
import { addDays, formatDate, formatHour, localDate, money } from "@/lib/booking";
import { legacySchedule, resolveSchedule } from "@/lib/schedule";
import type { VenueSettings } from "@/lib/types";
import { ScheduleRows } from "./schedule-rows";

export function ScheduleOverview({ venue, ready, courtCount, resortReserved = false }: { venue: VenueSettings; ready: boolean; courtCount: number; resortReserved?: boolean }) {
  const today = localDate();
  const config = ready ? venue.schedule_config ?? legacySchedule(venue) : null;
  const schedule = config && resolveSchedule({ ...venue, schedule_config: config }, today);
  const blocks = schedule?.blocks ?? [];
  const active = config?.overrides.find((period) => period.id === schedule?.override?.id);
  const openPlayOnly = blocks.length > 0 && blocks.every((block) => block.kind === "open_play");
  const upcoming = config?.overrides
    .filter((p) => p.start_date > today)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  return (
    <section className="public-schedule" aria-labelledby="play-schedule-title">
      <div className="landing-card-heading">
        <h2 id="play-schedule-title">Today’s play schedule</h2>
        <p><time dateTime={today}>{formatDate(today, { weekday: "long", month: "long", day: "numeric" })}</time> · Philippine time</p>
      </div>
      {active && (
        <p><strong>{active.name}</strong> · Regular hours resume {formatDate(addDays(active.end_date, 1))}.</p>
      )}
      {resortReserved ? <p>The resort is reserved today. Public court reservations are closed.</p> : !config || courtCount === 0 || blocks.length === 0 ? (
        <p>{!config ? "Play schedule is currently unavailable."
          : courtCount === 0 ? "No active courts are available today." : "No sessions are scheduled today."}</p>
      ) : (
        <ul className="public-schedule-today" role="list">
          {blocks.map((block) => (
            <li key={block.id}>
              <span className="landing-package-icon" aria-hidden="true">
                {block.kind === "court" ? <CalendarDays size={19} /> : <Users size={19} />}
              </span>
              <div>
                <strong>{block.kind === "court" ? "Private court" : "Open play"}</strong>
                <span>{formatHour(block.start)} – {formatHour(block.end)}</span>
              </div>
              <strong>{money(block.rate)} <small>{block.kind === "court" ? "per court / hour" : "per person"}</small></strong>
            </li>
          ))}
        </ul>
      )}
      {active && active.start_date !== active.end_date && (
        <details>
          <summary>{active.name} · {formatDate(active.start_date)}–{formatDate(active.end_date)}</summary>
          <ScheduleRows blocks={active.blocks} courtCount={courtCount} label={active.name} />
        </details>
      )}
      {config && (
        <details>
          <summary>Regular weekly schedule</summary>
          <ScheduleRows blocks={config.weekly} courtCount={courtCount} label="Regular weekly schedule" />
        </details>
      )}
      {upcoming && (
        <details>
          <summary>
            {upcoming.name} · {formatDate(upcoming.start_date)}–
            {formatDate(upcoming.end_date)}
          </summary>
          <ScheduleRows blocks={upcoming.blocks} courtCount={courtCount} label={upcoming.name} />
        </details>
      )}
      <Link href={`/book?date=${today}${openPlayOnly ? "&play=open" : ""}`} className="landing-action">
        View availability <ArrowUpRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}
