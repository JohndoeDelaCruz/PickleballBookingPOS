"use client";

import { useEffect, useState } from "react";
import type { StackRankings } from "@/lib/paddle-stack";
import { createClient } from "@/lib/supabase/client";

export function usePaddleStackAvatars(session: string, rankings?: StackRankings) {
  const [avatars, setAvatars] = useState<Record<string, string>>({});
  const avatarRoster = rankings?.players.map(({ id }) => id).sort().join(",");

  useEffect(() => {
    if (!avatarRoster) return;
    const controller = new AbortController();
    let loading = false;

    async function loadAvatars() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const { data, error } = await createClient().rpc("paddle_stack_monitor_avatars", { p_session: session })
          .abortSignal(controller.signal);
        if (!error && !controller.signal.aborted) setAvatars(data ?? {});
      } catch {
        // The next refresh can retry without interrupting the standings.
      } finally {
        loading = false;
      }
    }

    void loadAvatars();
    const timer = window.setInterval(loadAvatars, 60_000);
    document.addEventListener("visibilitychange", loadAvatars);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", loadAvatars);
    };
  }, [session, avatarRoster]);

  return avatars;
}
