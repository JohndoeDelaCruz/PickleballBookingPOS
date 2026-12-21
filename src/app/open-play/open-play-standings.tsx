import type { ReactNode } from "react";
import Link from "next/link";
import { Trophy } from "lucide-react";
import styles from "./open-play.module.css";

const percent = new Intl.NumberFormat("en-PH", { style: "percent" });

type Standing = {
  id: string | number;
  rank: number | null;
  name: string;
  wins: number;
  losses: number;
  draws: number;
  played: number;
  detail: string;
  photo?: string;
  href?: string;
  isYou?: boolean;
};

function PlayerAvatar({ name, photo, lazy = false }: { name: string; photo?: string | null; lazy?: boolean }) {
  const initials = name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
  return <span className={styles.avatar} aria-hidden="true">
    {photo ? <img src={photo} width={56} height={56} alt="" loading={lazy ? "lazy" : undefined} decoding="async" /> : initials}
  </span>;
}

export function OpenPlayLeaderCard({ id, label, title, subtitle, player, children }: {
  id: string;
  label: string;
  title: string;
  subtitle: string;
  player?: { name: string; photo?: string | null };
  children?: ReactNode;
}) {
  return (
    <section className={styles.monthHero} aria-labelledby={id}>
      <div className={styles.courtLines} aria-hidden="true" />
      <div>
        <p className={styles.featuredLabel}><Trophy size={16} aria-hidden="true" /> {label}</p>
        <h2 id={id}>{title}</h2>
        <p className={styles.heroSubtitle}>{subtitle}</p>
      </div>
      {player ? <PlayerAvatar {...player} /> : <span className={styles.trophy}><Trophy size={31} strokeWidth={1.55} aria-hidden="true" /></span>}
      {children}
    </section>
  );
}

function StandingRow({ player }: { player: Standing }) {
  const identity = <>
    <PlayerAvatar name={player.name} photo={player.photo} lazy />
    <span>
      <strong>{player.name}{player.isYou && <small className={styles.you}>You</small>}</strong>
      <small>{player.wins}W · {player.losses}L{player.draws > 0 && ` · ${player.draws}D`} · {player.played} played</small>
    </span>
  </>;

  return (
    <tr data-you={player.isYou || undefined}>
      <td className={styles.place}>
        {player.rank ?? <><span aria-hidden="true">—</span><span className="sr-only">Unranked</span></>}
      </td>
      <th scope="row">
        {player.href ? <Link className={`${styles.player} ${styles.profileLink}`} href={player.href}
          aria-label={`View profile for ${player.name}`}>{identity}</Link> : <div className={styles.player}>{identity}</div>}
      </th>
      <td className={styles.rate}>
        <strong>{percent.format(player.wins / player.played)}</strong>
        <small>{player.detail}</small>
      </td>
    </tr>
  );
}

export function OpenPlayStandings({ caption, players, unrankedLabel, emptyMessage }: {
  caption: string;
  players: Standing[];
  unrankedLabel: string;
  emptyMessage: string;
}) {
  if (!players.length) return <div className={styles.empty}><p>{emptyMessage}</p></div>;
  const ranked = players.filter((player) => player.rank !== null);
  const unranked = players.filter((player) => player.rank === null);

  return (
    <div className={styles.list}>
      <table className={styles.standings}>
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">Win rate</th></tr></thead>
        {ranked.length > 0 && <tbody>{ranked.map((player) => <StandingRow key={player.id} player={player} />)}</tbody>}
        {unranked.length > 0 && (
          <tbody>
            <tr className={styles.qualifying}><th scope="rowgroup" colSpan={3}>{unrankedLabel}</th></tr>
            {unranked.map((player) => <StandingRow key={player.id} player={player} />)}
          </tbody>
        )}
      </table>
    </div>
  );
}
