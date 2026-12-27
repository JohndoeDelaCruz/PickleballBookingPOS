"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, LogOut, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isPlayerDashboardPath } from "@/lib/player-bookings";
import { isPlayerPath } from "@/lib/player";
import { isPaddleStackDisplayPath } from "@/lib/paddle-stack";
import { PublicWordmark } from "./brand";

export function Header({
  signedIn,
  staff,
  venueName,
}: {
  signedIn: boolean;
  staff: boolean;
  venueName: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const menuButton = useRef<HTMLButtonElement>(null);
  const landing = pathname === "/";
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  if (pathname === "/login" || pathname.startsWith("/demo") || pathname.startsWith("/staff") || pathname.startsWith("/admin") || (pathname === "/account" && staff) || isPaddleStackDisplayPath(pathname) || (signedIn && !staff && isPlayerPath(pathname)))
    return null;
  const wordmark = <PublicWordmark venueName={venueName} />;
  const links = [
    { href: landing ? "/#club" : "/resort", label: "The resort" },
    { href: "/#play", label: "Pickleball" },
    { href: "/#journal", label: "Gallery" },
    ...(landing ? [{ href: "/#visit", label: "Visit us" }] : []),
  ];
  const account = staff ? "/staff" : signedIn ? "/my-bookings" : "/login";
  async function signOut() {
    await createClient().auth.signOut();
    setOpen(false);
    router.push("/");
    router.refresh();
  }
  if (signedIn && isPlayerDashboardPath(pathname)) {
    return (
      <header className="club-header player-dashboard-header">
        {wordmark}
        <nav aria-label="Player navigation">
          <Link href="/my-bookings" aria-current={pathname === "/my-bookings" ? "page" : undefined}>My bookings</Link>
          <Link href="/book">Find a court</Link>
          {staff && <Link href="/staff">Workspace</Link>}
        </nav>
        <button type="button" className="player-signout" aria-label="Sign out" title="Sign out" onClick={signOut}>
          <LogOut size={18} aria-hidden="true" />
        </button>
      </header>
    );
  }
  return (
    <header className={`club-header${landing ? " club-header-home" : ""}`} data-surface="solid">
      {wordmark}
      {landing && (
        <nav aria-label="Explore the venue" className="landing-nav">
          {links.map(({ href, label }) => <a key={href} href={href.slice(1)}>{label}</a>)}
        </nav>
      )}
      <div className="club-header-actions">
        <Link className="club-account-link" href={account}>
          {staff ? "Workspace" : signedIn ? "Player home" : "Login"}
        </Link>
        {signedIn && (
          <button
            className="club-signout"
            aria-label="Sign out"
            title="Sign out"
            onClick={signOut}
          >
            <LogOut size={16} />
          </button>
        )}
        <Link className="club-reserve-link club-reserve-desktop" href={pathname === "/book" ? "/resort" : "/book"}>
          {pathname === "/book" ? "Book the resort" : "Reserve a court"} <ArrowUpRight size={16} />
        </Link>
        <Link className="club-reserve-link club-mobile-account-link" href={account}>
          {staff ? "Workspace" : signedIn ? "My bookings" : "Login"}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <button
          ref={menuButton}
          className="club-menu-toggle"
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
          aria-controls="club-mobile-links"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {open && (
        <nav
          id="club-mobile-links"
          className="club-mobile-links"
          aria-label="Mobile navigation"
        >
          {links.map((l, i) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)}>
              <span>0{i + 1}</span>
              {l.label}
              <ArrowUpRight size={22} />
            </Link>
          ))}
          <Link href={account} onClick={() => setOpen(false)}>
            <span>0{links.length + 1}</span>
            {staff ? "Workspace" : signedIn ? "My bookings" : "Login"}
            <ArrowUpRight size={22} />
          </Link>
          <Link
            className="mobile-reserve"
            href="/book"
            onClick={() => setOpen(false)}
          >
            {landing ? "Reserve a court" : "Your next game starts here"} <ArrowUpRight size={22} />
          </Link>
          {signedIn && (
            <button onClick={signOut}>
              <LogOut size={15} />
              Sign out
            </button>
          )}
        </nav>
      )}
    </header>
  );
}
