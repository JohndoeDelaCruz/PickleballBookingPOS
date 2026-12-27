"use client";

import { useState } from "react";
import { ChevronDown, KeyRound } from "lucide-react";
import { ChangePasswordForm } from "@/components/change-password-form";
import styles from "./settings.module.css";

export function PlayerPasswordSection() {
  const [open, setOpen] = useState(false);
  return (
    <details className={`${styles.card} ${styles.securityCard}`} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={styles.row}>
        <span className={styles.icon}><KeyRound size={19} aria-hidden="true" /></span>
        <span>Change password</span>
        <ChevronDown className={styles.expand} size={19} aria-hidden="true" />
      </summary>
      {open && <ChangePasswordForm grouped />}
    </details>
  );
}
