import { getVenueInitial } from "@/lib/venue-brand";

export function GET(request: Request) {
  const initial = new URL(request.url).searchParams.get("initial") ?? "";
  if (initial !== getVenueInitial(initial)) return new Response(null, { status: 404 });

  return new Response(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="#ff693d"/>
  <text x="32" y="32" dy=".03em" text-anchor="middle" dominant-baseline="central"
    font-family="system-ui, sans-serif" font-size="46" font-weight="900" fill="#252520">${initial}</text>
</svg>`,
    {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
      },
    },
  );
}
