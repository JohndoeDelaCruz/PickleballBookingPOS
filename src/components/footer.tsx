"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { isPlayerDashboardPath } from "@/lib/player-bookings";
import { isPlayerPath } from "@/lib/player";
import { isPaddleStackDisplayPath } from "@/lib/paddle-stack";
import { PublicWordmark, VenueLogo } from "./brand";

export function Footer({ signedIn = false, staff = false, venueName }: { signedIn?: boolean; staff?: boolean; venueName: string }) {
  const path = usePathname();
  if (path === "/login" || path.startsWith("/demo") || path.startsWith("/staff") || path.startsWith("/admin") || (path === "/account" && staff) || isPaddleStackDisplayPath(path) || (signedIn && !staff && isPlayerPath(path))) return null;
  if (path === "/") {
    return (
      <footer className="landing-footer">
        <div>
          <PublicWordmark venueName={venueName} />
          <nav aria-label="Booking links">
            <Link href="/resort">Book the resort</Link>
            <Link href="/book">Reserve a court</Link>
            <Link href="/court-rules">Court rules</Link>
            <a href="#main">Back to top <ArrowUp size={15} aria-hidden="true" /></a>
          </nav>
        </div>
        <div>
          <span>© {new Date().getFullYear()} {venueName}</span>
          <nav aria-label="Site information">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/demo">Management demo</Link>
            <Link href="/staff">Staff access</Link>
          </nav>
        </div>
      </footer>
    );
  }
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
        <p>
          A little time away.
          <br />A good day together.
        </p>
        <div>
          <Link href="/resort">Book the resort <ArrowUpRight size={17} /></Link>
          <Link href="/book">
            Reserve a court <ArrowUpRight size={17} />
          </Link>
          <Link href="/court-rules">
            Before you play <ArrowUpRight size={17} />
          </Link>
          <Link href="/demo">
            Explore the management demo <ArrowUpRight size={17} />
          </Link>
        </div>
        <span className="footer-club-label">
          GETAWAYS.
          <br />
          CELEBRATIONS.
          <br />
          PICKLEBALL.
        </span>
      </div>
      <Link href="/" className="footer-masthead" aria-label={`${venueName} home`}>
        <VenueLogo className="footer-venue-logo" large />
        <span className="footer-masthead-name">{venueName}</span>
        <span className="footer-masthead-arrow"><ArrowUpRight aria-hidden="true" focusable="false" strokeWidth={1.5} /></span>
      </Link>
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
