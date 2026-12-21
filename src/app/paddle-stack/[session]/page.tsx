import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PaddleStackLive } from "@/components/paddle-stack";
import app from "@/components/player-app.module.css";

export const metadata: Metadata = {
  title: "Open Play Live Board",
  robots: { index: false, follow: false },
};

export default async function PublicPaddleStack({
  params,
  searchParams,
}: {
  params: Promise<{ session: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const [{ session }, { view }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(session).success) notFound();
  return (
    <main id="main" className={app.page}>
      <PaddleStackLive session={session} initialView={view === "rankings" || view === "queue" ? view : "matches"} />
    </main>
  );
}
