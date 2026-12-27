import type { Metadata } from "next";
import localFont from "next/font/local";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { PublicWordmark } from "@/components/brand";
import layout from "@/components/player-page.module.css";
import styles from "@/components/auth.module.css";
import { getSession, getVenueName } from "@/lib/data";
import { authRedirect } from "@/lib/redirect";

export const metadata: Metadata = { title: "Your account" };
const googleSans = localFont({ src: "./google-sans-medium.woff2", weight: "500", display: "swap", adjustFontFallback: false, variable: "--font-google-button" });

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string | string[];
    recovery?: string;
    error?: string;
    deleted?: string;
  }>;
}) {
  const params = await searchParams;
  const recovery = params.recovery === "true";
  const googleError = params.error === "google-cancelled"
    ? "Google sign-in was canceled. Try again when you’re ready."
    : params.error === "google" ? "We couldn’t finish signing in with Google. Try again or use your email." : undefined;
  const [{ user, staff }, venueName] = await Promise.all([
    getSession(),
    getVenueName(),
  ]);
  if (user && !recovery && !params.error)
    redirect(authRedirect(params.next, staff));
  return (
    <main id="main" className={`${layout.page} ${styles.entry} ${googleSans.variable}`}>
      <header className={styles.header}>
        <PublicWordmark venueName={venueName} />
        <Link className={styles.browse} href="/book">
          Browse courts <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>
      <div className={styles.content}>
        <div className={styles.visual}>
          <Image
            src="/images/casa-court-pool.webp"
            alt=""
            fill
            sizes="(min-width: 1240px) 590px, (min-width: 850px) 48vw, (min-width: 580px) 550px, 100vw"
            loading="eager"
          />
          <p>In good <em>company.</em></p>
        </div>
        <AuthForm
          next={typeof params.next === "string" ? params.next : undefined}
          recovery={recovery}
          initialGoogleError={googleError}
          initialMessage={params.deleted === "1" && !recovery && !params.error ? "Your account has been deleted." : undefined}
          initialError={
            params.error === "access"
              ? "You’re signed in, but we couldn’t load your account access. Please try again."
              : params.error === "confirmation"
                ? "This confirmation link is invalid or has expired. If your email is already confirmed, log in below."
                : params.error && !googleError
                  ? "That sign-in link couldn’t restore your session. If you confirmed your email, try logging in with your email and password."
                  : undefined
          }
        />
      </div>
      <footer className={styles.footer}>
        <span>© {new Date().getFullYear()} {venueName}</span>
        <div>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms</Link>
        </div>
      </footer>
    </main>
  );
}
