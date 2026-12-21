"use client";

import { useState } from "react";
import { KeyRound, Minus, Plus } from "lucide-react";
import { ChangePasswordForm } from "@/components/change-password-form";
import app from "@/components/player-app.module.css";
import styles from "@/components/player.module.css";

export function PlayerPasswordSection() {
  const [open, setOpen] = useState(false);
  return (
    <details className={`${app.card} ${styles.securityCard}`} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={styles.settingsRow}>
        <span className={app.iconTile}><KeyRound size={19} aria-hidden="true" /></span>
        <span>Change password</span>
        {open ? <Minus size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
      </summary>
      {open && <ChangePasswordForm grouped />}
    </details>
  );
}
