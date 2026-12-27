import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { History, Trophy } from "lucide-react";
import { isValidDate } from "@/lib/booking";
import { getSession } from "@/lib/data";
import type { MonthlyLeaderboard, SessionHistory } from "@/lib/paddle-stack";
import layout from "@/components/player-page.module.css";
import bookings from "@/components/booking-layout.module.css";
import { DashboardRetry } from "@/components/dashboard-retry";
import { DashboardLink } from "@/components/dashboard-link";
import { playerLeaderboardPath, playerOpenPlayPath } from "@/lib/player";
import { createClient } from "@/lib/supabase/server";
import { Leaderboard, OpenPlayBanner, SessionArchive } from "./open-play-views";
import styles from "./open-play.module.css";

export const metadata: Metadata = { title: "Open Play", robots: { index: false, follow: false } };

type Search = { view?: string; month?: string; page?: string };

export default async function OpenPlay({ searchParams }: { searchParams: Promise<Search> }) {
  const [{ user }, params] = await Promise.all([getSession(), searchParams]);
  const leaderboard = params.view === "leaderboard";
  const monthDate = `${params.month}-01`;
  const month = typeof params.month === "string" && !params.month.startsWith("0000") && isValidDate(monthDate)
    ? monthDate : undefined;
  const rawPage = Number(params.page);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 && rawPage <= 2147483647 ? rawPage : 1;
  if (!user) {
    const next = leaderboard
      ? `${playerLeaderboardPath}${month ? `&month=${params.month}` : ""}`
      : page > 1 ? `${playerOpenPlayPath}?page=${page}` : playerOpenPlayPath;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  return (
    <main id="main" className={`${layout.page} ${styles.openPlay} player-dashboard`}>
      <OpenPlayBanner />
      <nav className={`${bookings.views} ${styles.tabs}`} aria-label="Open Play views">
        <DashboardLink href={playerOpenPlayPath} aria-current={!leaderboard ? "page" : undefined} scroll={false}>
          <History size={17} aria-hidden="true" /> Session history
        </DashboardLink>
        <DashboardLink href={playerLeaderboardPath} aria-current={leaderboard ? "page" : undefined} scroll={false}>
          <Trophy size={17} aria-hidden="true" /> Leaderboard
        </DashboardLink>
      </nav>
      <Suspense key={leaderboard ? month ?? "current" : page} fallback={
        <div role="status" className={bookings.placeholders}>
          <span className="sr-only">Loading {leaderboard ? "leaderboard" : "session history"}…</span>
          <span aria-hidden="true" /><span aria-hidden="true" />
        </div>
      }>
        <OpenPlayContent leaderboard={leaderboard} month={month} page={page} />
      </Suspense>
    </main>
  );
}

async function OpenPlayContent({ leaderboard, month, page }: { leaderboard: boolean; month?: string; page: number }) {
  const db = await createClient();
  const { data, error } = leaderboard
    ? await db.rpc("paddle_stack_monthly_leaderboard", { p_month: month })
    : await db.rpc("paddle_stack_session_history", { p_page: page });
  if (error || !data) {
    return <div className="dashboard-feedback" role="status">
      <p>{leaderboard ? "The leaderboard" : "Session history"} couldn’t be loaded.</p>
      <DashboardRetry label={leaderboard ? "Retry leaderboard" : "Retry session history"} />
    </div>;
  }
  return leaderboard
    ? <Leaderboard data={data as MonthlyLeaderboard} />
    : <SessionArchive data={data as SessionHistory} page={page} />;
}
