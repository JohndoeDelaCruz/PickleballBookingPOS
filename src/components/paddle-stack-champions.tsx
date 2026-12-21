"use client";

import { useEffect, useState, useTransition } from "react";
import { ThumbsUp, Trophy } from "lucide-react";
import { stackError, type SessionChampion, type StackFinalResults, type StackRankings } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "./toast";
import styles from "./paddle-stack.module.css";

const winRate = new Intl.NumberFormat("en-PH", { style: "percent" });

function ChampionCard({ champion, player, session, finalizedAt, shared }: {
  champion: SessionChampion;
  player: StackRankings["players"][number];
  session: string;
  finalizedAt: string;
  shared: boolean;
}) {
  return (
    <article className={styles.championCard}>
      <div className={styles.championIdentity}>
        <span className={styles.championTrophy}><Trophy size={20} aria-hidden="true" /></span>
        <div>
          <p className={styles.championLabel}>{shared ? "Session co-champion" : "Session champion"}</p>
          <h4>{player.name}</h4>
          <p>{player.wins}W · {player.losses}L · {player.played} played · {winRate.format(player.wins / player.played)} win rate</p>
        </div>
      </div>
      <SessionChampionKudos champion={champion} name={player.name} session={session} finalizedAt={finalizedAt}
        className={styles.championActions} />
    </article>
  );
}

export function SessionChampionKudos({ champion, name, session, finalizedAt, className }: {
  champion: SessionChampion;
  name: string;
  session: string;
  finalizedAt: string;
  className: string;
}) {
  const [reaction, setReaction] = useState<Pick<SessionChampion, "kudos" | "given">>(champion);
  const [pending, startTransition] = useTransition();
  const showToast = useToast();

  function toggleKudos() {
    startTransition(async () => {
      try {
        const { data, error } = await createClient().rpc("paddle_stack_set_kudos", {
          p_session: session,
          p_player: champion.player_id,
          p_finalized_at: finalizedAt,
          p_given: !reaction.given,
        });
        if (error) throw error;
        setReaction(data);
      } catch (error) {
        showToast(stackError(error, "Kudos couldn’t be updated. Try again."), "error");
      }
    });
  }

  return (
    <div className={className}>
      {champion.can_give && (
        <button type="button" className={`button button-small ${styles.kudosButton}`} disabled={pending}
          aria-label={`${reaction.given ? "Remove kudos for" : "Give kudos to"} ${name}`}
          aria-pressed={reaction.given} onClick={toggleKudos}>
          <ThumbsUp size={16} aria-hidden="true" /> {reaction.given ? "Kudos given" : "Give kudos"}
        </button>
      )}
      <span aria-live="polite">{reaction.kudos} kudos</span>
    </div>
  );
}

export function SessionChampions({ session, initialResults }: { session: string; initialResults?: StackFinalResults }) {
  const [loaded, setLoaded] = useState<StackFinalResults | null>(null);

  useEffect(() => {
    if (initialResults) return;
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await createClient().rpc("paddle_stack_final_results", { p_session: session })
          .abortSignal(controller.signal);
        if (!error && !controller.signal.aborted) setLoaded(data as StackFinalResults | null);
      } catch {
        // The standings can still render when recognition is temporarily unavailable.
      }
    }
    void load();
    return () => controller.abort();
  }, [initialResults, session]);

  const results = initialResults ?? loaded;
  if (!results || !results.champions.length) return null;
  const players = new Map(results.rankings.players.map((player) => [player.id, player]));
  return (
    <div className={styles.sessionChampions} role="group" aria-label="First place recognition">
      {results.champions.map((champion) => {
        const player = players.get(champion.player_id);
        return player && <ChampionCard key={`${results.finalized_at}:${player.id}`} champion={champion} player={player}
          session={session} finalizedAt={results.finalized_at} shared={results.champions.length > 1} />;
      })}
    </div>
  );
}
