import { venueLogo } from "@/lib/venue-brand";

export function GET(request: Request) {
  const url = new URL(request.url);
  return Response.redirect(new URL(url.searchParams.get("size") === "512" ? venueLogo.large : venueLogo.standard, url), 302);
}
