import "server-only";

import { cache } from "react";
import type { PlayerRecognition } from "./paddle-stack";
import { emptyPlayerProfile, playerProfileSchema } from "./player";
import { createClient } from "./supabase/server";

export const getPlayerProfile = cache(async (userId: string) => {
  const db = await createClient();
  const columns = "nickname,bio,skill_level,playing_hand,avatar_data";
  const withCover = await db.from("player_profiles").select(`${columns},cover_data`).eq("user_id", userId).maybeSingle();
  const coverAvailable = withCover.error?.code !== "42703";
  const { data, error } = coverAvailable ? withCover
    : await db.from("player_profiles").select(columns).eq("user_id", userId).maybeSingle();
  if (error) return { profile: emptyPlayerProfile, available: false, coverAvailable: false };
  if (!data) return { profile: emptyPlayerProfile, available: true, coverAvailable };
  const result = playerProfileSchema.safeParse(data);
  return result.success
    ? { profile: result.data, available: true, coverAvailable }
    : { profile: emptyPlayerProfile, available: false, coverAvailable: false };
});

export const getPlayerRecognition = cache(async (includeTitles: boolean) => {
  const db = await createClient();
  const { data, error } = await db.rpc("paddle_stack_my_recognition", { p_include_titles: includeTitles });
  return error ? null : data as PlayerRecognition | null;
});

export const getPlayerProfileVisitCount = cache(async () => {
  const db = await createClient();
  const { data, error } = await db.rpc("my_player_profile_visit_count");
  return !error && typeof data === "number" && Number.isSafeInteger(data) && data >= 0 ? data : null;
});
