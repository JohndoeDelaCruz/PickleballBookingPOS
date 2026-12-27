import { Eye } from "lucide-react";
import app from "./player-app.module.css";
import styles from "./player.module.css";

const number = new Intl.NumberFormat("en-PH");

export function PlayerProfileVisits({ count, className = "" }: { count: number | null; className?: string }) {
  return (
    <section className={`${app.card} ${styles.profileVisits} ${className}`} aria-labelledby="profile-visits-heading">
      <span className={app.iconTile}><Eye size={20} aria-hidden="true" /></span>
      <div>
        <h2 id="profile-visits-heading">Profile visits</h2>
        <p>{count === null ? "Visits couldn’t be loaded." : "Signed-in visitors, counted once per day."}</p>
      </div>
      {count !== null && <strong aria-label={`${number.format(count)} total visits`}>{number.format(count)}</strong>}
    </section>
  );
}
