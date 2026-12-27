"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { authRedirect, safeRedirect } from "@/lib/redirect";
import { readStaffMembership } from "@/lib/session-access";
import { authCallbackUrl } from "@/lib/site-url";
import { captchaOptions, captchaTokenSchema, turnstileSiteKey } from "@/lib/captcha";
import { TurnstileCheck } from "./turnstile-check";
import styles from "./auth.module.css";

export function AuthForm({
  next,
  recovery = false,
  initialError = "",
  initialGoogleError = "",
  initialMessage = "",
}: {
  next?: string;
  recovery?: boolean;
  initialError?: string;
  initialGoogleError?: string;
  initialMessage?: string;
}) {
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "reset">(
    recovery ? "reset" : "login",
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const previousMode = useRef(mode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [name, setName] = useState("");
  const [pendingMethod, setPendingMethod] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState(initialError);
  const [googleError, setGoogleError] = useState(initialGoogleError);
  const [message, setMessage] = useState(initialMessage);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaRevision, setCaptchaRevision] = useState(0);
  const busy = pendingMethod !== null;
  const offersGoogle = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN_ENABLED === "true" && (mode === "login" || mode === "signup");
  const needsCaptcha = mode !== "reset" && Boolean(turnstileSiteKey);
  const router = useRouter();
  const safeNext = safeRedirect(next, "");

  useEffect(() => {
    if (previousMode.current !== mode) heading.current?.focus();
    previousMode.current = mode;
  }, [mode]);

  useEffect(() => {
    function resume(event: PageTransitionEvent) {
      if (event.persisted) setPendingMethod(null);
    }
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, []);

  async function continueWithGoogle() {
    if (busy || !offersGoogle) return;
    setPendingMethod("google");
    setError("");
    setMessage("");
    setGoogleError("");
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: authCallbackUrl(window.location.origin, safeNext, "google"),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch {
      setGoogleError("We couldn’t open Google sign-in. Try again or use your email.");
      setPendingMethod(null);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setGoogleError("");
    if (needsCaptcha && !captchaTokenSchema.safeParse(captchaToken).success) {
      setError("Complete the security check before continuing.");
      return;
    }
    setPendingMethod("email");
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      async function finishSignIn() {
        let staff: boolean;
        try {
          staff = await readStaffMembership(supabase);
        } catch {
          throw new Error(
            "You’re signed in, but we couldn’t load your account access. Please try again.",
          );
        }
        router.replace(authRedirect(next, staff));
        router.refresh();
      }
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
          options: needsCaptcha ? captchaOptions(captchaToken) : undefined,
        });
        if (error) throw error;
        await finishSignIn();
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            ...(needsCaptcha ? captchaOptions(captchaToken) : {}),
            data: { full_name: name },
            emailRedirectTo: authCallbackUrl(window.location.origin, safeNext),
          },
        });
        if (error) throw error;
        if (data.session) {
          await finishSignIn();
        } else
          setMessage(
            "Check your email to confirm your account, then come back and sign in. If you already have an account, use Log in.",
          );
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          ...(needsCaptcha ? captchaOptions(captchaToken) : {}),
          redirectTo: authCallbackUrl(
            window.location.origin,
            "/login?recovery=true",
          ),
        });
        if (error) throw error;
        setMessage(
          "If an account exists for that email, we’ve sent a password reset link.",
        );
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        await finishSignIn();
      }
    } catch (err) {
      setError(
        (err as { code?: string }).code === "captcha_failed"
          ? "The security check couldn’t be verified. Please try again."
          : (err as Error).message || "Something went wrong. Please try again.",
      );
    } finally {
      if (needsCaptcha) {
        setCaptchaToken("");
        setCaptchaRevision((value) => value + 1);
      }
      setPendingMethod(null);
    }
  }
  function changeMode(value: typeof mode) {
    setMode(value);
    setPasswordVisible(false);
    setCaptchaToken("");
    setCaptchaRevision((revision) => revision + 1);
    setError("");
    setGoogleError("");
    setMessage("");
  }
  return (
    <form className={styles.form} method="post" onSubmit={submit}>
      <div className={styles.intro}>
        <h1 ref={heading} tabIndex={-1}>
          {mode === "signup"
            ? "Create an account"
            : mode === "forgot"
              ? "Reset your password"
              : mode === "reset"
                ? "Choose a new password"
                : "Log in"}
        </h1>
        {mode === "forgot" && (
          <p>Enter your email and we’ll send a link to reset your password.</p>
        )}
        {mode === "reset" && <p>Use at least 8 characters for your new password.</p>}
      </div>
      {offersGoogle && (
        <div className={styles.social}>
          <button type="button" className={styles.google} disabled={busy} aria-busy={pendingMethod === "google" || undefined} onClick={continueWithGoogle}>
            <Image src="/google-g.png" alt="" width={18} height={18} />
            <span>{pendingMethod === "google" ? "Opening Google…" : mode === "signup" ? "Sign up with Google" : "Sign in with Google"}</span>
          </button>
          <div className={styles.divider}>or use email</div>
        </div>
      )}
      {googleError && <div className="error-message" role="alert">{googleError}</div>}
      <div className={styles.fields}>
        {mode === "signup" && (
          <label className={styles.field}>
            <span>Full name</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              name="name"
              autoComplete="name"
              placeholder="Your full name"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
        )}
        {mode !== "reset" && (
          <label className={styles.field}>
            <span>Email address</span>
            <input
              type="email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
          </label>
        )}
        {mode !== "forgot" && (
          <div className={styles.field}>
            <div className={styles.passwordLabel}>
              <label htmlFor="auth-password">{mode === "reset" ? "New password" : "Password"}</label>
              {mode === "login" && (
                <button type="button" disabled={busy} onClick={() => changeMode("forgot")}>
                  Forgot password?
                </button>
              )}
            </div>
            <div className={styles.password}>
              <input
                id="auth-password"
                name="password"
                type={passwordVisible ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "login" ? "Your password" : "At least 8 characters"}
                required
                minLength={mode === "login" ? 1 : 8}
                maxLength={128}
              />
              <button
                type="button"
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                {passwordVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
          </div>
        )}
      </div>
      {needsCaptcha && (
        <TurnstileCheck
          key={mode}
          action={mode === "forgot" ? "password_reset" : mode}
          revision={captchaRevision}
          onToken={setCaptchaToken}
        />
      )}
      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}
      {message && (
        <div className="success-message" role="status">
          {message}
        </div>
      )}
      <button
        type="submit"
        className={styles.submit}
        aria-busy={pendingMethod === "email" || undefined}
        disabled={busy || (needsCaptcha && !captchaToken)}
      >
        {pendingMethod === "email"
          ? "One moment…"
          : mode === "signup"
            ? "Create account"
            : mode === "forgot"
              ? "Send reset link"
              : mode === "reset"
                ? "Update password"
                : "Log in"}
        <ArrowRight size={18} aria-hidden="true" />
      </button>
      {mode === "signup" && (
        <p className={styles.privacy}>
          By creating an account, you agree to our <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.
          We use your details to manage your reservations.
        </p>
      )}
      {mode !== "reset" && (
        <div className={styles.switchMode}>
          {mode !== "forgot" && (
            <span>{mode === "login" ? "New here?" : "Already have an account?"}</span>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => changeMode(mode === "login" ? "signup" : "login")}
          >
            {mode === "forgot" && <ArrowLeft size={16} aria-hidden="true" />}
            {mode === "login" ? "Create account" : mode === "forgot" ? "Back to login" : "Log in"}
          </button>
        </div>
      )}
    </form>
  );
}
