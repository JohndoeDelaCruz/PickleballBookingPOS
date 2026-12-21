import Link from "next/link";
import Image from "next/image";
import { defaultVenueName, venueLogo } from "@/lib/venue-brand";

export function VenueLogo({ className, large = false }: { className?: string; large?: boolean }) {
  const size = large ? 512 : 192;
  return <Image src={large ? venueLogo.large : venueLogo.standard} width={size} height={size}
    alt="" className={className} unoptimized />;
}

export function PublicWordmark({ venueName }: { venueName: string }) {
  return (
    <Link href="/" className="club-wordmark" aria-label={`${venueName} home`} title={venueName}>
      <VenueLogo className="club-wordmark-logo" />
      <span className="club-wordmark-copy">
        <span className="club-wordmark-name">{venueName}</span>
        <small>Private resort &amp; events place</small>
      </span>
    </Link>
  );
}

export function Brand({
  venueName = defaultVenueName,
  light = false,
  compact = false,
}: {
  venueName?: string;
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      href="/"
      className={`brand venue-brand ${light ? "brand-light" : ""} ${compact ? "brand-compact" : ""}`}
      aria-label={`${venueName} home`}
      title={venueName}
    >
      <VenueLogo className="venue-brand-logo" />
      <span className="brand-wordmark">
        <span className="brand-name">{venueName}</span>
        <span className="brand-subtitle">PRIVATE RESORT &amp; EVENTS PLACE</span>
      </span>
    </Link>
  );
}
