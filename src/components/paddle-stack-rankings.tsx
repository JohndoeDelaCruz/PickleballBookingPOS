import Link from "next/link";
import { Trophy } from "lucide-react";
import { playerResultProfilePath, type StackFinalResults, type StackRankings } from "@/lib/paddle-stack";
import { SessionChampions } from "./paddle-stack-champions";
import styles from "./paddle-stack.module.css";

const winRate = new Intl.NumberFormat("en-PH", { style: "percent" });
type RankedPlayer = StackRankings["players"][number];

function RankingsRow({ player, avatar, profileHref, minimumGames, final, inPanel }: {
  player: RankedPlayer;
  avatar?: string;
  profileHref?: string;
  minimumGames: number;
  final: boolean;
  inPanel: boolean;
}) {
  const gamesNeeded = minimumGames - player.played;
  const identity = (
    <>
      <span className={avatar ? `${styles.rankAvatar} ${styles.rankPhoto}` : styles.rankAvatar} aria-hidden="true">
        {avatar ? (
          <img src={avatar} alt="" width={36} height={36} loading="lazy" decoding="async" />
        ) : player.name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase()}
      </span>
      <span>
        <span className={styles.rankPlayerName}>{player.name}</span>
        <small>{player.wins}W · {player.losses}L{player.draws > 0 ? ` · ${player.draws}D` : ""} · {player.played} played</small>
      </span>
    </>
  );
  return (
    <tr data-top-rank={player.rank !== null && player.rank <= 3 ? player.rank : undefined}>
      <td>
        <span className={styles.rankPlace} aria-hidden={player.rank === null || undefined}>{player.rank ?? "—"}</span>
        {player.rank === null && <span className="sr-only">Unranked</span>}
      </td>
      <th scope="row">
        {profileHref ? (
          <Link href={profileHref} className={`${styles.rankedPlayer} ${styles.rankProfileLink}`}
            aria-label={`View profile for ${player.name}`}>
            {identity}
          </Link>
        ) : <span className={styles.rankedPlayer}>{identity}</span>}
      </th>
      <td>
        <strong>{winRate.format(player.wins / player.played)}</strong>
        <small>
          {player.rank === null && !final ? (
            <><span aria-hidden="true">{gamesNeeded} {inPanel ? "to qualify" : "more"}</span>
              <span className="sr-only">{gamesNeeded} more {gamesNeeded === 1 ? "game" : "games"} to qualify</span></>
          ) : `Pts ${player.points_for}–${player.points_against}`}
        </small>
      </td>
    </tr>
  );
}

function RankingsTable({ rankings, playerAvatars, profilePlayerIds, session, final, inPanel, groupUnranked }: {
  rankings: StackRankings;
  playerAvatars?: StackFinalResults["player_avatars"];
  profilePlayerIds?: string[];
  session?: string;
  final: boolean;
  inPanel: boolean;
  groupUnranked: boolean;
}) {
  const { players, minimum_games: minimumGames } = rankings;
  const profilePlayers = new Set(profilePlayerIds);
  const ranked = groupUnranked ? players.filter((player) => player.rank !== null) : players;
  const unranked = groupUnranked ? players.filter((player) => player.rank === null) : [];
  const renderRow = (player: RankedPlayer) => (
    <RankingsRow key={player.id} player={player} avatar={playerAvatars?.[player.id]}
      profileHref={session && profilePlayers.has(player.id) ? playerResultProfilePath(session, player.id) : undefined}
      minimumGames={minimumGames} final={final} inPanel={inPanel} />
  );
  return (
    <>
      {inPanel && <p className={styles.rankingsSummary}>
        <strong>{ranked.length} of {players.length} ranked</strong>
        <span>{minimumGames} games to qualify</span>
      </p>}
      <div className={styles.rankSheet}>
        <table className={styles.rankTable} aria-label="Session standings">
          <thead>
            <tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Win rate</th></tr>
          </thead>
          {ranked.length > 0 && <tbody>{ranked.map(renderRow)}</tbody>}
          {unranked.length > 0 && <tbody className={styles.qualifyingRows}>
            <tr><th colSpan={3} scope="rowgroup">{final ? "Unranked" : "Still qualifying"}</th></tr>
            {unranked.map(renderRow)}
          </tbody>}
        </table>
      </div>
      {inPanel && ranked.length > 0 && <p className={styles.rankingRule}>
        Ranked by win rate, then wins, then point differential.
      </p>}
    </>
  );
}

export function PaddleStackRankings({ rankings, final, inPanel = false, playerView = false, session, finalResults, playerAvatars, profilePlayerIds }: {
  rankings?: StackRankings;
  playerAvatars?: StackFinalResults["player_avatars"];
  profilePlayerIds?: string[];
  final: boolean;
  inPanel?: boolean;
  playerView?: boolean;
  session?: string;
  finalResults?: StackFinalResults;
}) {
  const Heading = playerView ? "h2" : "h3";
  return (
    <section className={`${styles.rankings}${playerView ? ` ${styles.playerRankings}` : ""}`} aria-label={inPanel ? undefined : "Session rankings"}>
      {!inPanel && <header>
        <Heading>{final ? playerView ? "Final standings" : "Final rankings" : "Session rankings"}</Heading>
        {rankings && <p className={styles.muted}>
          {playerView && final ? `${rankings.minimum_games} games to qualify`
            : `${final ? "Session complete" : "Updates after each match"} · ${rankings.minimum_games} games to qualify`}
        </p>}
      </header>}
      {final && session && rankings?.players.some((player) => player.rank === 1) && (
        <SessionChampions key={session} session={session} initialResults={finalResults} />
      )}
      {!rankings?.players.length ? (
        inPanel || playerView ? <div className={styles.rankingsEmpty}>
          <span><Trophy size={22} aria-hidden="true" /></span>
          <h3>{!rankings ? "Rankings unavailable" : final ? "No scored matches" : "Waiting for the first result"}</h3>
          {rankings && !final && <p>Standings update as staff or scorekeepers save final scores.</p>}
        </div> : <p className={styles.muted}>
          {rankings ? "Rankings appear after the first scored match." : "Rankings are unavailable for this session."}
        </p>
      ) : <RankingsTable rankings={rankings} playerAvatars={playerAvatars} profilePlayerIds={profilePlayerIds}
        session={session} final={final} inPanel={inPanel} groupUnranked={inPanel || playerView} />}
    </section>
  );
}
