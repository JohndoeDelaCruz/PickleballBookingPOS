import type { Metadata } from "next";
import localFont from "next/font/local";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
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
  const wordmark = (
    <Link href="/" aria-label={`${venueName} home`} className="club-wordmark" title={venueName}>
      <span className="club-wordmark-name">
        {venueName}<span className="wordmark-dot" aria-hidden="true">.</span>
      </span>
    </Link>
  );

  return (
    <main id="main" className={`player-entry ${googleSans.variable}`}>
      <div className="auth-visual">
        <div className="auth-visual-photo">
          <Image
            src="/images/rally-detail.webp"
            alt=""
            fill
            sizes="(min-width: 850px) 50vw, 100vw"
            loading="eager"
          />
        </div>
        <div className="auth-visual-brand">{wordmark}</div>
        <p>In good<br />company.</p>
      </div>
      <div className="auth-panel">
        <div className="auth-panel-brand">{wordmark}</div>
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
        <footer className="auth-panel-footer">
          <span>© {new Date().getFullYear()} {venueName}</span>
          <div>
            <Link href="/book">Browse courts</Link>
            <Link href="/privacy">Privacy policy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </footer>
      </div>
    </main>
  );
}
