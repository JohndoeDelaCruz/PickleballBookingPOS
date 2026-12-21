import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import app from "@/components/player-app.module.css";
import { PlayerIdentity } from "@/components/player-identity";
import { PlayerMatchRecord } from "@/components/player-match-record";
import styles from "@/components/player.module.css";
import { formatDate } from "@/lib/booking";
import { playerFinalResultsPath } from "@/lib/paddle-stack";
import { playerResultProfileSchema } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";
import { RecordPlayerProfileVisit } from "./record-player-profile-visit";

export const metadata: Metadata = { title: "Player profile", robots: { index: false, follow: false } };

export default async function OpenPlayPlayerProfile({ params }: { params: Promise<{ session: string; player: string }> }) {
  const { session, player } = await params;
  const uuid = z.uuid();
  if (!uuid.safeParse(session).success || !uuid.safeParse(player).success) notFound();

  const db = await createClient();
  const { data, error } = await db.rpc("paddle_stack_result_profile", { p_session: session, p_player: player });
  if (!error && data === null) notFound();
  const profile = playerResultProfileSchema.safeParse(data).data;
  const record = profile?.session_record;
  const date = profile?.session_date;

  return (
    <main id="main" className={app.page}>
      <header className={styles.resultProfileHeader}>
        <Link href={playerFinalResultsPath(session)} className={app.quietAction}>Back to results</Link>
        {date && <time dateTime={date}>{formatDate(date, { month: "short", day: "numeric", year: "numeric" })} · Open Play</time>}
      </header>
      {error || !profile ? (
        <p className="error-message" role="alert">Player profile couldn’t be loaded. Refresh to try again.</p>
      ) : (
        <>
          <PlayerIdentity profile={profile} showMembership={false} compact />
          {record && <PlayerMatchRecord id="player-session-record" period="This session" record={record}>
            <div className={styles.resultProfileDetails}>
              <span>{record.rank === null ? "Unranked" : `Rank #${record.rank}`}</span>
              <span>Points {record.points_for}–{record.points_against}</span>
              {record.draws > 0 && <span>{record.draws} {record.draws === 1 ? "draw" : "draws"}</span>}
            </div>
          </PlayerMatchRecord>}
          {profile.can_record_visit && <RecordPlayerProfileVisit session={session} player={player} />}
        </>
      )}
    </main>
  );
}
