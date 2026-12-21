import app from "@/components/player-app.module.css";
import styles from "@/components/player.module.css";

export default function LoadingPlayerProfile() {
  return (
    <main id="main" className={app.page}>
      <div className={styles.resultProfileLoading} role="status">
        <span className="sr-only">Loading player profile…</span>
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </div>
    </main>
  );
}
