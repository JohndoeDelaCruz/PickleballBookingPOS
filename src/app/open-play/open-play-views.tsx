import Link from "next/link";
import { CalendarDays, CircleHelp, History } from "lucide-react";
import { formatDate, formatHour } from "@/lib/booking";
import { playerFinalResultsPath, type MonthlyLeaderboard, type SessionHistory, type SessionHistoryItem } from "@/lib/paddle-stack";
import { playerLeaderboardPath, playerOpenPlayPath } from "@/lib/player";
import { OpenPlayLeaderCard, OpenPlayStandings } from "./open-play-standings";
import styles from "./open-play.module.css";

const percent = new Intl.NumberFormat("en-PH", { style: "percent" });
const differential = new Intl.NumberFormat("en-PH", { signDisplay: "exceptZero" });
const monthFormat = { month: "long", year: "numeric" } as const;

function sessionTime(session: SessionHistoryItem) {
  return `${formatHour(session.start_hour)}–${formatHour(session.end_hour)}`;
}

function sessionStats({ match_count, player_count }: SessionHistoryItem) {
  return match_count > 0
    ? `${match_count} ${match_count === 1 ? "match" : "matches"} · ${player_count} ${player_count === 1 ? "player" : "players"}`
    : "No scored matches";
}

function archiveHref(page: number) {
  return page === 1 ? playerOpenPlayPath : `${playerOpenPlayPath}?page=${page}`;
}

export function SessionArchive({ data, page }: { data: SessionHistory; page: number }) {
  const featured = page === 1 ? data.sessions[0] : undefined;
  const previous = featured ? data.sessions.slice(1) : data.sessions;

  return (
    <div className={styles.content}>
      {featured && (
        <Link href={playerFinalResultsPath(featured.session_id)} prefetch={false} className={styles.featured}>
          <div className={styles.featuredContent}>
            <span className={styles.featuredLabel}><span aria-hidden="true" /> Latest results</span>
            <h2>{formatDate(featured.play_date, { month: "long", day: "numeric", year: "numeric" })}</h2>
            <span className={styles.featuredTime}>{sessionTime(featured)}</span>
            <div className={styles.featuredMeta}>
              <span>{sessionStats(featured)}{featured.attended && " · You attended"}</span>
              <span className={styles.featuredAction}>View results</span>
            </div>
          </div>
        </Link>
      )}
      {previous.length > 0 && (
        <section className={styles.group} aria-labelledby="past-open-play">
          <h2 id="past-open-play">Earlier sessions</h2>
          <ul className={styles.list} role="list">
            {previous.map((session) => (
              <li key={session.session_id}>
                <Link className={styles.sessionRow} href={playerFinalResultsPath(session.session_id)} prefetch={false}>
                  <span className={styles.dateTile} aria-hidden="true">
                    <strong>{formatDate(session.play_date, { day: "numeric" })}</strong>
                    <span>{formatDate(session.play_date, { month: "short" })}</span>
                  </span>
                  <span className={styles.sessionInfo}>
                    <strong>{formatDate(session.play_date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</strong>
                    <span>{sessionTime(session)}</span>
                    <span>{sessionStats(session)}{session.attended && " · You attended"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!data.sessions.length && (
        <section className={styles.empty}>
          <History size={25} aria-hidden="true" />
          <h2>{page === 1 ? "No completed sessions yet" : "No older sessions"}</h2>
          <p>{page === 1 ? "Results appear here once a session finishes." : "Go back to see the available results."}</p>
        </section>
      )}
      {(page > 1 || data.has_more) && (
        <nav className={styles.archivePager} aria-label="Session history pages">
          {page > 1 && <Link href={archiveHref(page - 1)}>Newer</Link>}
          {data.has_more && <Link href={archiveHref(page + 1)}>Older</Link>}
        </nav>
      )}
    </div>
  );
}

function nextMonth(month: string, offset: number) {
  const date = new Date(`${month}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}

function monthHref(month: string) {
  return `${playerLeaderboardPath}&month=${month.slice(0, 7)}`;
}

export function Leaderboard({ data }: { data: MonthlyLeaderboard }) {
  const { month, first_month: firstMonth, current_month: currentMonth, minimum_matches: minimumMatches,
    minimum_sessions: minimumSessions, players } = data;
  const label = formatDate(month, monthFormat);
  const leaders = players.filter((player) => player.place === 1);
  const leader = leaders.length === 1 ? leaders[0] : undefined;
  const standings = players.map((player) => ({
    ...player,
    id: player.position,
    rank: player.place,
    isYou: player.is_you,
    photo: player.avatar_data ?? player.leader_photo ?? undefined,
    detail: `${player.sessions} ${player.sessions === 1 ? "session" : "sessions"} · ${differential.format(player.point_difference)} pts`,
  }));

  return (
    <div className={styles.content}>
      <nav className={styles.month} aria-label="Leaderboard month">
        {month > firstMonth ? (
          <Link href={monthHref(nextMonth(month, -1))} aria-label="Previous month" scroll={false}>Previous</Link>
        ) : <span />}
        <h2><CalendarDays size={17} aria-hidden="true" /><time dateTime={month.slice(0, 7)}>{label}</time></h2>
        {month < currentMonth ? (
          <Link href={monthHref(nextMonth(month, 1))} aria-label="Next month" scroll={false}>Next</Link>
        ) : <span />}
      </nav>
      <OpenPlayLeaderCard id="player-of-month" label="Player of the Month"
        title={leader ? leader.name : leaders.length ? `${leaders.length} tied for first`
          : month === currentMonth ? "The race is open" : "No month leader"}
        subtitle={leader
          ? `${month === currentMonth ? "Current leader" : "Month leader"} · ${percent.format(leader.wins / leader.played)} win rate`
          : leaders.length ? leaders.map((player) => player.name).join(" · ")
            : `${minimumMatches} scored matches across ${minimumSessions} sessions to qualify`}
        player={leader && { name: leader.name, photo: leader.avatar_data ?? leader.leader_photo }} />
      <section className={styles.group} aria-labelledby="monthly-standings">
        <h2 id="monthly-standings">Standings</h2>
        <OpenPlayStandings caption={`Open Play leaderboard for ${label}`} players={standings} unrankedLabel="Qualifying"
          emptyMessage="No scored matches linked to player accounts this month." />
        <details className={styles.rules}>
          <summary><CircleHelp size={17} aria-hidden="true" /> How rankings work</summary>
          <p>Play at least {minimumMatches} scored matches across {minimumSessions} completed sessions in the same month.
            Rank is based on win rate, then wins, then point differential. Players with the same numbers share a rank.</p>
          <p>Use your registered account at check-in, including for walk-ins. Matches count on the session date in Philippine time.</p>
        </details>
      </section>
    </div>
  );
}
