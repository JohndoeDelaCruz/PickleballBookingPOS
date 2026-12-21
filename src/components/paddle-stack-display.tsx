"use client";

import { useEffect, useRef, useState } from "react";
import { ListOrdered, Maximize, Monitor, Trophy } from "lucide-react";
import { formatDate, formatHour } from "@/lib/booking";
import type { StackBoard, StackRankings } from "@/lib/paddle-stack";
import { MatchTeams } from "./match-teams";
import { usePaddleStackAvatars } from "./use-paddle-stack-avatars";
import { useStackBoard } from "./use-paddle-stack-board";
import { VenueLogo } from "./brand";
import styles from "./paddle-stack-display.module.css";

type MonitorScreen = Screen & { isPrimary: boolean; availLeft: number; availTop: number };
type MonitorWindow = Window & { getScreenDetails?: () => Promise<{ screens: MonitorScreen[] }> };

const statuses: Record<StackBoard["status"], string> = {
  check_in: "Check-in open",
  playing: "Live",
  ending: "Finishing games",
  closed: "Session complete",
};
const rankPageSize = 8;
const winRate = new Intl.NumberFormat("en-PH", { style: "percent" });

function MonitorRankings({ session, rankings, final }: { session: string; rankings?: StackRankings; final: boolean }) {
  const [page, setPage] = useState(0);
  const avatars = usePaddleStackAvatars(session, rankings);
  const players = rankings?.players ?? [];
  const pages = Math.max(1, Math.ceil(players.length / rankPageSize));
  const showing = page % pages;
  const start = showing * rankPageSize;

  useEffect(() => {
    if (pages <= 1) return;
    const timer = window.setInterval(() => setPage((current) => (current + 1) % pages), 12000);
    return () => window.clearInterval(timer);
  }, [pages]);

  return (
    <section className={`${styles.panel} ${styles.rankings}`} aria-labelledby="monitor-rankings">
      <div className={styles.panelHeading}>
        <h2 id="monitor-rankings"><Trophy aria-hidden="true" /> {final ? "Final rankings" : "Rankings"}</h2>
        {pages > 1 && <span>{start + 1}–{Math.min(start + rankPageSize, players.length)} of {players.length}</span>}
      </div>
      {players.length ? (
        <table className={styles.rankTable}>
          <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Win rate</th></tr></thead>
          <tbody>
            {players.slice(start, start + rankPageSize).map((player) => {
              const avatar = avatars[player.id];
              return (
                <tr key={player.id} data-first={player.rank === 1 || undefined}>
                  <td aria-label={player.rank === null ? "Unranked" : undefined}>{player.rank ?? "–"}</td>
                  <th scope="row">
                    <div className={styles.rankedPlayer}>
                      <span className={styles.rankAvatar} aria-hidden="true">
                        {avatar ? <img src={avatar} alt="" width={72} height={72} decoding="async" />
                          : player.name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase()}
                      </span>
                      <div>
                        {player.name}
                        <small>{player.wins}W · {player.losses}L{player.draws > 0 && ` · ${player.draws}D`} · {player.played} played</small>
                      </div>
                    </div>
                  </th>
                  <td>{winRate.format(player.wins / player.played)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p>{final ? "No scored matches." : "Rankings appear after the first scored match."}</p>}
      {rankings && <p className={styles.secondary}>{rankings.minimum_games} matches to qualify</p>}
    </section>
  );
}

function MonitorQueue({ board }: { board: StackBoard }) {
  const nextIds = board.next_players ?? board.waiting.slice(0, 4).map(({ id }) => id);
  const next = board.opening_shuffle_pending || nextIds.length < 4
    ? [] : board.waiting.filter((player) => nextIds.includes(player.id));
  const waiting = board.waiting.filter((player) => !next.some(({ id }) => id === player.id));
  const queueOpen = board.status === "check_in" || board.status === "playing";

  return (
    <section className={styles.panel} aria-labelledby="monitor-queue">
      <div className={styles.panelHeading}>
        <h2 id="monitor-queue"><ListOrdered aria-hidden="true" /> Up next</h2>
        {queueOpen && <span>{board.waiting.length} waiting</span>}
      </div>
      {!queueOpen ? <p>The queue is closed.</p> : (
        <>
          {next.length === 4 ? (
            <ol className={styles.nextGroup} aria-label="Next group">
              {next.map(({ id, name }) => <li key={id}>{name}</li>)}
            </ol>
          ) : <p>{board.opening_shuffle_pending ? "Staff will draw the opening group at the first call."
            : board.waiting.length ? "Waiting for four players." : "No players are waiting."}</p>}
          {waiting.length > 0 && (
            <div className={styles.waitingGroup}>
              <h3 id="monitor-waiting-list">Waiting list</h3>
              <ul role="list" aria-labelledby="monitor-waiting-list" tabIndex={0}>
                {waiting.map(({ id, name }) => <li key={id}>{name}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export function PaddleStackDisplay({ session, venueName }: { session: string; venueName: string }) {
  const { board, loading, connectionLost } = useStackBoard(session);
  const screen = useRef<HTMLElement>(null);
  const [supportsPlacement, setSupportsPlacement] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setSupportsPlacement(typeof (window as MonitorWindow).getScreenDetails === "function");
  }, []);

  async function moveToSecondMonitor() {
    const monitorWindow = window as MonitorWindow;
    try {
      const details = await monitorWindow.getScreenDetails?.();
      const second = details?.screens.find((item) => !item.isPrimary);
      if (!second) {
        setMessage("Set your computer to extend its displays, then try again.");
        return;
      }
      window.moveTo(second.availLeft, second.availTop);
      window.resizeTo(second.availWidth, second.availHeight);
      setMessage("Once this window is on the second monitor, select Fullscreen.");
    } catch {
      setMessage("Drag this window to the second monitor, then select Fullscreen.");
    }
  }

  async function enterFullscreen() {
    try {
      if (screen.current?.requestFullscreen) {
        await screen.current.requestFullscreen();
        return;
      }
    } catch {
      // Browser fullscreen is also available from the window menu.
    }
    setMessage("Use your browser’s full-screen command on this window.");
  }

  return (
    <main id="main" className={styles.display} ref={screen}>
      <header className={styles.header}>
        <div className={styles.venueHeading}>
          <VenueLogo className={styles.venueLogo} />
          <div>
            <p className={styles.venue}>{venueName}</p>
            <h1>Open play</h1>
          </div>
        </div>
        {board && (
          <div className={styles.session}>
            <p>{formatDate(board.play_date)} · {formatHour(board.start_hour)}–{formatHour(board.end_hour)}</p>
            <span data-live={board.status === "playing" && !connectionLost}>{connectionLost ? "Reconnecting…" : statuses[board.status]}</span>
          </div>
        )}
      </header>
      <div className={styles.setup}>
        <p role="status">{message || "Move this window to your second monitor, then select Fullscreen."}</p>
        <div>
          {supportsPlacement && <button type="button" onClick={() => void moveToSecondMonitor()}>
            <Monitor size={17} aria-hidden="true" /> Move to second monitor
          </button>}
          <button type="button" onClick={() => void enterFullscreen()}><Maximize size={17} aria-hidden="true" /> Fullscreen</button>
        </div>
      </div>

      {board ? (
        <div className={styles.boards}>
          <MonitorQueue board={board} />
          <section className={`${styles.panel} ${styles.courts}`} aria-labelledby="monitor-courts">
            <div className={styles.panelHeading}><h2 id="monitor-courts">Courts</h2></div>
            {board.courts.map((court) => {
              const game = court.game;
              return (
                <article key={court.id} className={styles.court}>
                  <div className={styles.panelHeading}>
                    <h3>{court.name}</h3>
                    <span>{game && !game.finished_at ? "On court" : !court.active ? "Inactive" : game ? "Last final score" : "Court free"}</span>
                  </div>
                  {game ? <MatchTeams game={game} monitor /> : <p>Waiting for a game.</p>}
                </article>
              );
            })}
          </section>
          <MonitorRankings session={session} rankings={board.rankings} final={board.status === "closed"} />
        </div>
      ) : (
        <p className={styles.feedback} role="status">
          {connectionLost ? "Couldn’t connect to the live board. Reconnecting…" : loading ? "Loading open play…" : "This session has expired or is unavailable."}
        </p>
      )}
    </main>
  );
}
