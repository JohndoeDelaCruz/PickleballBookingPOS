import Link from "next/link";

export function Brand({
  venueName = "rally",
  light = false,
  compact = false,
}: {
  venueName?: string;
  light?: boolean;
  compact?: boolean;
}) {
  const firstLetter = venueName.match(/\p{L}\p{M}*/u)?.[0] ?? "R";
  const uppercase = firstLetter.toUpperCase();
  const initial = /^\p{L}\p{M}*$/u.test(uppercase) ? uppercase : firstLetter;

  return (
    <Link
      href="/"
      className={`brand rally-brand ${light ? "brand-light" : ""} ${compact ? "brand-compact" : ""}`}
      aria-label={`${venueName} home`}
      title={venueName}
    >
      {initial === "R" ? (
        <svg className="rally-symbol" viewBox="0 0 32 32" aria-hidden="true">
          <path
            d="M3 5h15q9 0 9 8 0 5-5 7l7 8H18l-8-10v10H3z"
            fill="currentColor"
          />
          <path d="M10 11h7q3 0 3 2t-3 2h-7z" fill="var(--cream)" />
        </svg>
      ) : (
        <span className="rally-symbol rally-initial" aria-hidden="true">{initial}</span>
      )}
      <span className="brand-wordmark">
        <span className="brand-name">{venueName}{!venueName.endsWith(".") && <span aria-hidden="true">.</span>}</span>
        <span className="brand-subtitle">PICKLEBALL SOCIAL CLUB</span>
      </span>
    </Link>
  );
}
