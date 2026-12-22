"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowUpRight, CalendarDays, House, Settings, UserRound, Users, Palmtree, ShoppingBag } from "lucide-react";
import { isPaddleStackDisplayPath, isPlayerBoardPath } from "@/lib/paddle-stack";
import { isPlayerPath, playerAccountPath, playerBookingsPath, playerHomePath, playerOpenPlayPath, playerProfilePath } from "@/lib/player";
import styles from "./player.module.css";
import { DashboardLink } from "./dashboard-link";
import { VenueLogo } from "./brand";

const resortPath = "/resort/reservations";

const links = [
  { label: "Home", href: playerHomePath, icon: House },
  { label: "Bookings", href: playerBookingsPath, icon: CalendarDays },
  { label: "Resort stays", href: resortPath, icon: Palmtree },
  { label: "Open play", href: playerOpenPlayPath, icon: Users },
  { label: "Pickup orders", href: "/order", icon: ShoppingBag },
  { label: "Profile", href: playerProfilePath, icon: UserRound },
  { label: "Settings", href: playerAccountPath, icon: Settings },
] as const;

export function PlayerNavigation({ venueName }: { venueName: string }) {
  const path = usePathname();
  const search = useSearchParams();
  if (!isPlayerPath(path) || isPaddleStackDisplayPath(path)) return null;

  const active = path === playerHomePath ? playerHomePath
    : path === playerAccountPath || path === playerProfilePath ? path
    : path === "/membership" || path === "/membership/apply" ? playerAccountPath
    : path === playerOpenPlayPath || isPlayerBoardPath(path) || (path === "/book" && search.get("play") === "open") ? playerOpenPlayPath
    : playerBookingsPath;
  const resortActive = path === "/resort" || path === resortPath || path.startsWith(`${resortPath}/`);
  const orderActive = path === "/order" || path.startsWith("/order/");
  const activeHref = resortActive ? resortPath : orderActive ? "/order" : active;

  return (
    <nav className={styles.navigation} aria-label="Player navigation" data-player-nav>
      <Link className={styles.navigationBrand} href="/" aria-label={`${venueName} website`}>
        <VenueLogo /><strong>{venueName}</strong>
      </Link>
      <div className={styles.navigationInner}>
        {links.map(({ label, href, icon: Icon }) => (
          <DashboardLink key={href} href={href} aria-current={href === activeHref ? (path === href ? "page" : "location") : undefined}
            className={href === resortPath || href === "/order" ? styles.desktopOnly : undefined}
            data-mobile-fallback={(href === playerBookingsPath && resortActive) || (href === playerHomePath && orderActive) || undefined}
            eager={href === playerProfilePath || href === playerOpenPlayPath}
            prefetchOnIntent={href !== playerHomePath && href !== playerBookingsPath && href !== resortPath && href !== "/order"}>
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
          </DashboardLink>
        ))}
      </div>
      <Link href="/" className={styles.navigationWebsite}>Visit website <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </nav>
  );
}
