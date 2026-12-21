"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

export async function recordPlayerProfileVisit(session: string, player: string) {
  if (!uuid.safeParse(session).success || !uuid.safeParse(player).success) return;
  const db = await createClient();
  await db.rpc("record_player_profile_visit", { p_session: session, p_player: player });
}
