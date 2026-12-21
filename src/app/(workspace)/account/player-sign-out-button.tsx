"use client";

import { useFormStatus } from "react-dom";
import { DoorOpen } from "lucide-react";
import app from "@/components/player-app.module.css";
import styles from "@/components/player.module.css";

export function PlayerSignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${styles.settingsRow} ${styles.settingsSignOut}`} disabled={pending}>
      <span className={app.iconTile}><DoorOpen size={19} aria-hidden="true" /></span>
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
