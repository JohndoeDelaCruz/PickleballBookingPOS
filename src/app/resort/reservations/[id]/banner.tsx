import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUpRight } from "lucide-react";
import styles from "@/components/booking-layout.module.css";

export function StayBanner({ staff = false, guestCourt, payment }: {
  staff?: boolean;
  guestCourt?: boolean;
  payment?: boolean;
}) {
  return (
    <header className={styles.banner} data-resort>
      <h1>Resort <em>reservation</em></h1>
      <div className={styles.actions}>
        <Link href={staff ? "/admin/resort" : "/resort/reservations"}>
          <ArrowLeft size={17} aria-hidden="true" /> Resort stays
        </Link>
        {guestCourt || payment ? (
          <a href={guestCourt ? "#guest-court" : "#stay-payment"}>
            {guestCourt ? "Guest court" : "Payment"} <ArrowDown size={16} aria-hidden="true" />
          </a>
        ) : (
          <Link href="/resort">Packages <ArrowUpRight size={16} aria-hidden="true" /></Link>
        )}
      </div>
    </header>
  );
}
