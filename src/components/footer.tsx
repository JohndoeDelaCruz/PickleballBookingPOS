"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { isPlayerDashboardPath } from "@/lib/player-bookings";
import { isPlayerPath } from "@/lib/player";
import { isPaddleStackDisplayPath } from "@/lib/paddle-stack";
import { VenueLogo } from "./brand";

export function Footer({ signedIn = false, staff = false, venueName }: { signedIn?: boolean; staff?: boolean; venueName: string }) {
  const path = usePathname();
  if (path === "/login" || path.startsWith("/demo") || path.startsWith("/staff") || path.startsWith("/admin") || (path === "/account" && staff) || isPaddleStackDisplayPath(path) || (signedIn && !staff && isPlayerPath(path))) return null;
  if (isPlayerDashboardPath(path)) {
    return (
      <footer className="player-dashboard-footer">
        <span>{venueName}</span>
        <Link href="/privacy">Privacy</Link>
      </footer>
    );
  }
  return (
    <footer className="club-footer">
      <div className="club-footer-upper">
        <Link href="/" className="footer-masthead" aria-label={`${venueName} home`}>
          <VenueLogo className="footer-venue-logo" />
          <span className="footer-masthead-name">{venueName}</span>
        </Link>
        <div>
          <h2>Reservations</h2>
          <Link href="/resort">Book the resort <ArrowUpRight size={17} /></Link>
          <Link href="/book">
            Reserve a court <ArrowUpRight size={17} />
          </Link>
          <Link href="/membership">Membership <ArrowUpRight size={17} /></Link>
        </div>
        <div>
          <h2>Information</h2>
          <Link href="/court-rules">
            Before you play <ArrowUpRight size={17} />
          </Link>
          <Link href="/#visit">Contact and directions <ArrowUpRight size={17} /></Link>
          <Link href="/demo">
            Explore the management demo <ArrowUpRight size={17} />
          </Link>
        </div>
      </div>
      <div className="club-footer-bottom">
        <span>© {new Date().getFullYear()} {venueName}</span>
        <div>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/staff">Staff access</Link>
          <a href="#main">Back to top <ArrowUp size={14} aria-hidden="true" focusable="false" /></a>
        </div>
      </div>
    </footer>
  );
}
