"use client";

import { useEffect } from "react";
import { recordPlayerProfileVisit } from "./actions";

export function RecordPlayerProfileVisit({ session, player }: { session: string; player: string }) {
  useEffect(() => {
    async function recordVisit() {
      try {
        await recordPlayerProfileVisit(session, player);
      } catch {
        // A visit can be retried the next time the profile is opened.
      }
    }

    void recordVisit();
  }, [session, player]);

  return null;
}
