import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, CircleHelp, Plus } from "lucide-react";
import { BookingDate } from "@/components/booking-layout";
import bookings from "@/components/booking-layout.module.css";
import { DashboardLink } from "@/components/dashboard-link";
import { formatDate, formatHour } from "@/lib/booking";
import { playerFinalResultsPath, type MonthlyLeaderboard, type SessionHistory, type SessionHistoryItem } from "@/lib/paddle-stack";
import { playerBookingsPath, playerLeaderboardPath, playerOpenPlayBookingPath, playerOpenPlayPath } from "@/lib/player";
import { OpenPlayLeaderCard, OpenPlayStandings } from "./open-play-standings";
import styles from "./open-play.module.css";

const percent = new Intl.NumberFormat("en-PH", { style: "percent" });
const differential = new Intl.NumberFormat("en-PH", { signDisplay: "exceptZero" });
const monthFormat = { month: "long", year: "numeric" } as const;

export function OpenPlayBanner() {
  return (
    <header className={`${bookings.banner} ${styles.banner}`}>
      <h1>Open <em>Play</em></h1>
      <div className={bookings.actions}>
        <DashboardLink href={playerOpenPlayBookingPath} prefetchOnIntent={false}>
          <Plus size={18} aria-hidden="true" /> Join a session
        </DashboardLink>
        <DashboardLink href={playerBookingsPath} prefetchOnIntent={false}>
          My bookings <ArrowUpRight size={16} aria-hidden="true" />
        </DashboardLink>
      </div>
    </header>
  );
}

function archiveHref(page: number) {
  return page === 1 ? playerOpenPlayPath : `${playerOpenPlayPath}?page=${page}`;
}

function SessionTicket({ session, latest }: { session: SessionHistoryItem; latest: boolean }) {
  const { session_id, play_date, start_hour, end_hour, match_count, player_count, attended } = session;
  return (
    <Link href={playerFinalResultsPath(session_id)} prefetch={false} data-latest={latest || undefined}
      className={`${bookings.ticket} ${styles.sessionRow}`}>
      <BookingDate date={play_date} />
      <div className={styles.sessionInfo}>
        <strong>{formatHour(start_hour)}–{formatHour(end_hour)}</strong>
        {(latest || attended) && (
          <div className={styles.tags}>
            {latest && <span>Latest results</span>}
            {attended && <span className={styles.attended}><Check size={14} aria-hidden="true" /> You attended</span>}
          </div>
        )}
      </div>
      <div className={styles.counts}>
        {match_count > 0 ? <>
          <span><b>{match_count}</b> {match_count === 1 ? "match" : "matches"}</span>
          <span><b>{player_count}</b> {player_count === 1 ? "player" : "players"}</span>
        </> : "No scored matches"}
      </div>
      <span className={styles.results}>View results <ArrowRight size={16} aria-hidden="true" /></span>
    </Link>
  );
}

export function SessionArchive({ data, page }: { data: SessionHistory; page: number }) {
  return (
    <div className={styles.content}>
      {data.sessions.length ? (
        <ul className={bookings.tickets} role="list" aria-label="Completed sessions">
          {data.sessions.map((session, index) => (
            <li key={session.session_id}>
              {session.play_date.slice(0, 7) !== data.sessions[index - 1]?.play_date.slice(0, 7) && (
                <h2 className={bookings.month}>{formatDate(session.play_date, monthFormat)}</h2>
              )}
              <SessionTicket session={session} latest={page === 1 && index === 0} />
            </li>
          ))}
        </ul>
      ) : (
        <section className={bookings.noBookings}>
          <h2>{page === 1 ? "No completed sessions yet" : "No older sessions"}</h2>
          <p>{page === 1 ? "Results appear here once a session finishes." : "Go back to see the available results."}</p>
          {page === 1 && <Link href={playerOpenPlayBookingPath} className={bookings.emptyAction}>
            Find a session <ArrowRight size={16} aria-hidden="true" />
          </Link>}
        </section>
      )}
      {(page > 1 || data.has_more) && (
        <nav className={styles.archivePager} aria-label="Session history pages">
          {page > 1 && <Link href={archiveHref(page - 1)}><ChevronLeft size={16} aria-hidden="true" /> Newer</Link>}
          <span>Page {page}</span>
          {data.has_more && <Link href={archiveHref(page + 1)}>Older <ChevronRight size={16} aria-hidden="true" /></Link>}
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
    detail: `${player.sessions}\u00a0${player.sessions === 1 ? "session" : "sessions"} · ${differential.format(player.point_difference)}\u00a0pts`,
  }));

  return (
    <>
      <nav className={styles.month} aria-label="Leaderboard month">
        {month > firstMonth ? (
          <Link href={monthHref(nextMonth(month, -1))} aria-label="Previous month" scroll={false}><ChevronLeft size={19} aria-hidden="true" /></Link>
        ) : <span />}
        <h2><time dateTime={month.slice(0, 7)}>{label}</time></h2>
        {month < currentMonth ? (
          <Link href={monthHref(nextMonth(month, 1))} aria-label="Next month" scroll={false}><ChevronRight size={19} aria-hidden="true" /></Link>
        ) : <span />}
      </nav>
      <div className={styles.league}>
        <div className={styles.spotlight}>
          <OpenPlayLeaderCard id="player-of-month" label="Player of the Month"
            title={leader ? leader.name : leaders.length ? `${leaders.length} tied for first`
              : month === currentMonth ? "The race is open" : "No month leader"}
            subtitle={leader
              ? `${month === currentMonth ? "Current leader" : "Month leader"} · ${percent.format(leader.wins / leader.played)} win rate`
              : leaders.length ? leaders.map((player) => player.name).join(" · ")
                : `${minimumMatches} scored matches across ${minimumSessions} sessions to qualify`}
            player={leader && { name: leader.name, photo: leader.avatar_data ?? leader.leader_photo }} />
          <details className={styles.rules}>
            <summary><CircleHelp size={17} aria-hidden="true" /> How rankings work</summary>
            <p>Play at least {minimumMatches} scored matches across {minimumSessions} completed sessions in the same month.
              Rank is based on win rate, then wins, then point differential. Players with the same numbers share a rank.</p>
            <p>Use your registered account at check-in, including for walk-ins. Matches count on the session date in Philippine time.</p>
          </details>
        </div>
        <section className={styles.group} aria-labelledby="monthly-standings">
          <h2 id="monthly-standings">Standings</h2>
          <OpenPlayStandings monthly caption={`Open Play leaderboard for ${label}`} players={standings} unrankedLabel="Qualifying"
            emptyMessage="No scored matches linked to player accounts this month." />
        </section>
      </div>
    </>
  );
}
