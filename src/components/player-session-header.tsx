import type { ReactNode } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { formatDate, formatHour } from "@/lib/booking";
import type { StackSession } from "@/lib/paddle-stack";
import app from "./player-app.module.css";
import styles from "./player-session.module.css";

export function PlayerSessionHeader({ title, session, status, live, action }: {
  title: string;
  session?: Pick<StackSession, "play_date" | "start_hour" | "end_hour">;
  status?: string;
  live?: boolean;
  action?: ReactNode;
}) {
  return (
    <header className={styles.heading}>
      <div className={app.header}><h1>{title}</h1>{action}</div>
      {session && (
        <div className={styles.hero}>
          <div className={styles.heroTop}>
            <time dateTime={session.play_date}>
              <CalendarDays size={16} aria-hidden="true" />
              {formatDate(session.play_date, { month: "long", day: "numeric", year: "numeric" })}
            </time>
            {status && <span className={styles.heroStatus} data-live={live || undefined}>{status}</span>}
          </div>
          <p className={styles.hours}>{formatHour(session.start_hour)}–{formatHour(session.end_hour)}</p>
          <p className={styles.timeZone}><Clock3 size={14} aria-hidden="true" /> Philippine time</p>
        </div>
      )}
    </header>
  );
}
