import type { ReactNode } from "react";
import type { PlayerMatchRecordStats } from "@/lib/player";
import { DashboardRetry } from "./dashboard-retry";
import styles from "./player-match-record.module.css";

export function PlayerMatchRecord({ id, period, record, emptyMessage = "No scored matches yet.", children, home = false }: {
  home?: boolean;
  id: string;
  period: string;
  record?: PlayerMatchRecordStats;
  emptyMessage?: string;
  children?: ReactNode;
}) {
  const winRate = record?.played ? Math.round(record.wins * 100 / record.played) : 0;
  return (
    <section className={styles.record} aria-labelledby={id} data-home={home || undefined}>
      <div className={styles.heading}>
        <h2 id={id}>Match record</h2>
        <span>{period}</span>
      </div>
      {record ? (
        <>
          <dl className={styles.stats}>
            <div><dt>Played</dt><dd>{record.played}</dd></div>
            <div><dt>Wins</dt><dd>{record.wins}</dd></div>
            <div><dt>Losses</dt><dd>{record.losses}</dd></div>
            <div>
              {home && <svg viewBox="0 0 100 100" aria-hidden="true">
                <circle cx="50" cy="50" r="46" />
                <circle cx="50" cy="50" r="46" pathLength="100" strokeDasharray={`${winRate} 100`} />
              </svg>}
              <dt>Win rate</dt><dd>{winRate}%</dd>
            </div>
          </dl>
          {!record.played && <p>{emptyMessage}</p>}
        </>
      ) : <div className="dashboard-feedback" role="status"><p>Match record couldn’t be loaded.</p><DashboardRetry label="Retry match record" /></div>}
      {children}
    </section>
  );
}
