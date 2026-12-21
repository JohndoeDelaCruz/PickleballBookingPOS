"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { CalendarDays, House, Settings, UserRound, Users } from "lucide-react";
import { isPaddleStackDisplayPath, isPlayerBoardPath } from "@/lib/paddle-stack";
import { isPlayerPath, playerAccountPath, playerBookingsPath, playerHomePath, playerOpenPlayPath, playerProfilePath } from "@/lib/player";
import styles from "./player.module.css";

const links = [
  { label: "Home", href: playerHomePath, icon: House },
  { label: "Bookings", href: playerBookingsPath, icon: CalendarDays },
  { label: "Open play", href: playerOpenPlayPath, icon: Users },
  { label: "Profile", href: playerProfilePath, icon: UserRound },
  { label: "Settings", href: playerAccountPath, icon: Settings },
] as const;

export function PlayerNavigation() {
  const path = usePathname();
  const search = useSearchParams();
  if (!isPlayerPath(path) || isPaddleStackDisplayPath(path)) return null;

  const active = path === playerHomePath ? playerHomePath
    : path === playerAccountPath || path === playerProfilePath ? path
    : path === playerOpenPlayPath || isPlayerBoardPath(path) || (path === "/book" && search.get("play") === "open") ? playerOpenPlayPath
    : playerBookingsPath;
  const activeIndex = links.findIndex(({ href }) => href === active);

  return (
    <nav className={styles.navigation} aria-label="Player navigation" data-player-nav>
      <div className={styles.navigationInner} style={{ "--active-tab": activeIndex, "--tab-count": links.length } as CSSProperties}>
        {links.map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} aria-current={href === active ? "page" : undefined}>
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
