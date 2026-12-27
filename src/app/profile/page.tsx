import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, ChevronRight, ThumbsUp, Trophy } from "lucide-react";
import layout from "@/components/player-page.module.css";
import { PlayerMatchRecord } from "@/components/player-match-record";
import { playerMatchRecordSchema, playerOpenPlayPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";
import { PlayerProfileForm } from "@/components/player-profile-form";
import { PlayerProfileVisits } from "@/components/player-profile-visits";
import { formatDate, formatHour } from "@/lib/booking";
import { getCurrentMembership, getSession } from "@/lib/data";
import { membershipStatus } from "@/lib/membership-applications";
import { playerFinalResultsPath } from "@/lib/paddle-stack";
import { getPlayerProfile, getPlayerProfileVisitCount, getPlayerRecognition } from "@/lib/player-data";
import styles from "@/components/player-profile.module.css";

export const metadata: Metadata = { title: "Player profile", robots: { index: false, follow: false } };

export default async function PlayerProfilePage() {
  const { user, staff } = await getSession();
  if (!user) redirect("/login?next=/profile");
  if (staff) redirect("/account");

  const db = await createClient();
  const [{ profile, available, coverAvailable }, membership, recognition, visits, record] = await Promise.all([
    getPlayerProfile(user.id), getCurrentMembership(user.id), getPlayerRecognition(true), getPlayerProfileVisitCount(),
    db.rpc("paddle_stack_my_match_record"),
  ]);
  const name = user.user_metadata?.full_name;
  const titles = recognition?.titles ?? [];

  return (
    <main id="main" className={`${layout.page} player-dashboard`}>
      <PlayerProfileForm name={typeof name === "string" ? name : undefined} joined={user.created_at}
        email={user.email} profile={profile} available={available} coverAvailable={coverAvailable}
        membership={membership && membershipStatus(membership)} hasChampionships={titles.length > 0}>
        <aside className={styles.activity} aria-label="Player activity">
          <PlayerMatchRecord home id="profile-match-record" period="All time"
            record={playerMatchRecordSchema.safeParse(record.data).data} emptyMessage="Play a scored match to start your record.">
            <Link className={styles.history} href={playerOpenPlayPath} prefetch={false}>
              Session history <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </PlayerMatchRecord>
          <PlayerProfileVisits count={visits} className={styles.visits} />
        </aside>
      </PlayerProfileForm>
      {titles.length > 0 && (
        <section className={styles.achievements} id="player-achievements" aria-labelledby="player-achievements-heading">
          <div className={styles.title}>
            <h2 id="player-achievements-heading">Recent achievements</h2>
            {recognition?.total_kudos !== undefined && (
              <span className={styles.kudosReceived}><ThumbsUp size={15} aria-hidden="true" />
                <strong>{recognition.total_kudos}</strong> kudos received</span>
            )}
          </div>
          <ul role="list">
            {titles.map(({ session_id, play_date, start_hour, end_hour, kudos_received }) => (
              <li key={session_id}>
                <Link href={playerFinalResultsPath(session_id)} prefetch={false}>
                  <span className={styles.achievementIcon}><Trophy size={18} aria-hidden="true" /></span>
                  <span><strong>Session champion</strong>
                    <small>{formatDate(play_date, { month: "short", day: "numeric", year: "numeric" })} ·{" "}
                      <span className={styles.time}>{formatHour(start_hour)}–{formatHour(end_hour)}</span>
                    </small>
                    {kudos_received !== undefined && <small>{kudos_received} kudos received</small>}
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
