"use client";

import { useEffect } from "react";

export function PlayerServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/player-sw.js", { updateViaCache: "none" }).catch(() => {});
    }
  }, []);

  return null;
}
