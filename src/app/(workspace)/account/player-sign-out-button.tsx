"use client";

import { useFormStatus } from "react-dom";
import { DoorOpen } from "lucide-react";
import styles from "./settings.module.css";

export function PlayerSignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${styles.row} ${styles.signOut}`} disabled={pending}
      aria-describedby="sign-out-scope">
      <span className={styles.icon}><DoorOpen size={19} aria-hidden="true" /></span>
      <span>{pending ? "Signing out…" : "Sign out"}<small id="sign-out-scope" aria-hidden="true">End your session on this device.</small></span>
    </button>
  );
}
