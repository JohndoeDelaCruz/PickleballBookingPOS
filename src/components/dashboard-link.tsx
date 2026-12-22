"use client";

import Link, { useLinkStatus } from "next/link";
import { useState, type ComponentProps } from "react";

function NavigationHint() {
  const { pending } = useLinkStatus();
  return <span className="dashboard-link-hint" data-pending={pending} aria-hidden="true" />;
}

export function DashboardLink({
  children, eager = false, prefetchOnIntent = true, prefetch, onMouseEnter, onFocus, onTouchStart, ...props
}: ComponentProps<typeof Link> & { eager?: boolean; prefetchOnIntent?: boolean }) {
  const [intent, setIntent] = useState(false);
  const active = props["aria-current"] === "page";
  const shouldPrefetch = active ? false : eager || (intent && prefetchOnIntent) ? true : prefetch;
  const markIntent = () => { if (prefetchOnIntent && !active) setIntent(true); };
  return (
    <Link {...props}
      prefetch={shouldPrefetch}
      onMouseEnter={(event) => { markIntent(); onMouseEnter?.(event); }}
      onFocus={(event) => { markIntent(); onFocus?.(event); }}
      onTouchStart={(event) => { markIntent(); onTouchStart?.(event); }}
    >
      {children}
      <NavigationHint />
    </Link>
  );
}
