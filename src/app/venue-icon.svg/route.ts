import { venueLogo } from "@/lib/venue-brand";

export function GET(request: Request) {
  return Response.redirect(new URL(venueLogo.favicon, request.url), 302);
}
