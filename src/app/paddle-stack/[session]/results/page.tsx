import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, CircleHelp } from "lucide-react";
import { z } from "zod";
import { OpenPlayLeaderCard, OpenPlayStandings } from "@/app/open-play/open-play-standings";
import leaderboard from "@/app/open-play/open-play.module.css";
import { MatchScoreLines } from "@/components/match-teams";
import { SessionChampionKudos } from "@/components/paddle-stack-champions";
import { PlayerSessionViews } from "@/components/player-session-views";
import app from "@/components/player-app.module.css";
import styles from "@/components/player-session.module.css";
import { formatDate, formatHour } from "@/lib/booking";
import { playerResultProfilePath, type StackFinalResults } from "@/lib/paddle-stack";
import { playerOpenPlayPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Open Play Results",
  robots: { index: false, follow: false },
};

const percent = new Intl.NumberFormat("en-PH", { style: "percent" });

export default async function OpenPlayResults({ params }: { params: Promise<{ session: string }> }) {
  const { session } = await params;
  if (!z.uuid().safeParse(session).success) notFound();
  const db = await createClient();
  const { data, error } = await db.rpc("paddle_stack_final_results", { p_session: session });
  const header = <header className={app.header}>
    <h1>Session results</h1>
    <Link href={playerOpenPlayPath} className={app.quietAction}>Session history</Link>
  </header>;
  if (error) return (
    <main id="main" className={`${app.page} ${leaderboard.page}`}>
      {header}
      <p className={leaderboard.empty} role="alert">Results couldn’t be loaded. Refresh to try again.</p>
    </main>
  );
  if (!data) notFound();
  const results = data as StackFinalResults;
  const { matches, player_avatars, profile_player_ids, finalized_at } = results;
  const { minimum_games: minimumGames, players } = results.rankings;
  const date = formatDate(results.play_date, { month: "long", day: "numeric", year: "numeric" });
  const leaders = players.filter((player) => player.rank === 1);
  const champions = new Map(results.champions.map((champion) => [champion.player_id, champion]));
  const profilePlayers = new Set(profile_player_ids);
  const rows = players.map((player) => ({
    ...player,
    photo: player_avatars?.[player.id],
    href: profilePlayers.has(player.id) ? playerResultProfilePath(session, player.id) : undefined,
    detail: `Pts ${player.points_for}–${player.points_against}`,
  }));
  const standings = (
    <div className={leaderboard.content}>
      {leaders.map((player) => {
        const champion = champions.get(player.id);
        return <OpenPlayLeaderCard key={player.id} id={`champion-${player.id}`}
          label={leaders.length === 1 ? "Session champion" : "Session co-champion"}
          title={player.name} subtitle={`${percent.format(player.wins / player.played)} win rate`}
          player={{ name: player.name, photo: player_avatars?.[player.id] }}>
          {champion && <SessionChampionKudos key={finalized_at} champion={champion} name={player.name}
            session={session} finalizedAt={finalized_at} className={leaderboard.heroActions} />}
        </OpenPlayLeaderCard>;
      })}
      <section className={leaderboard.group} aria-labelledby="final-standings">
        <h2 id="final-standings">Standings</h2>
        <OpenPlayStandings caption={`Open Play results for ${date}`} players={rows} unrankedLabel="Unranked"
          emptyMessage="No scored matches in this session." />
        {players.length > 0 && <details className={leaderboard.rules}>
          <summary><CircleHelp size={17} aria-hidden="true" /> How rankings work</summary>
          <p>Play at least {minimumGames} scored matches in the session to qualify. Rank is based on win rate, then wins,
            then point differential. Players with the same numbers share a rank.</p>
        </details>}
      </section>
    </div>
  );

  return (
    <main id="main" className={`${app.page} ${leaderboard.page}`}>
      {header}
      <div className={leaderboard.sessionDate}>
        <p><CalendarDays size={17} aria-hidden="true" /><time dateTime={results.play_date}>{date}</time></p>
        <span>{formatHour(results.start_hour)}–{formatHour(results.end_hour)} · Philippine time</span>
        <span>{matches && `${matches.length} scored ${matches.length === 1 ? "match" : "matches"} · `}
          {players.length} {players.length === 1 ? "player" : "players"}</span>
      </div>
      {matches?.length ? <PlayerSessionViews<"standings" | "scores"> id="session-results" label="Result views" initialView="standings" views={[
        { id: "standings", label: "Standings", content: standings },
        { id: "scores", label: "Match scores", content: <section className={app.group} aria-labelledby="final-match-scores">
          <header className={app.groupHeading}><h2 id="final-match-scores">Match scores</h2></header>
          <ol className={styles.results} role="list">
            {matches.map((match) => (
              <li key={match.id} className={app.card}>
                <p className={styles.resultCourt}>{match.court_name}</p>
                <MatchScoreLines game={match} />
              </li>
            ))}
          </ol>
        </section> },
      ]} /> : standings}
    </main>
  );
}
