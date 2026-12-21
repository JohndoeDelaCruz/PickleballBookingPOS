import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PaddleStackDisplay } from "@/components/paddle-stack-display";
import { getVenueName } from "@/lib/data";

export const metadata: Metadata = {
  title: "Open Play Monitor",
  robots: { index: false, follow: false },
};

export default async function OpenPlayMonitor({ params }: { params: Promise<{ session: string }> }) {
  const { session } = await params;
  if (!z.uuid().safeParse(session).success) notFound();
  return <PaddleStackDisplay session={session} venueName={await getVenueName()} />;
}
