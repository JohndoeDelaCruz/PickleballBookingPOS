import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authCallbackDestination } from "@/lib/auth-callback";
import { siteOrigin } from "@/lib/site-url";
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const supabase = await createClient();
  const destination = await authCallbackDestination(params, supabase);
  if (params.get("provider") === "google") {
    // Keep the browser on the origin that holds its PKCE and session cookies.
    return new NextResponse(null, { status: 307, headers: { Location: destination } });
  }
  const origin = siteOrigin(request.url, {
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
    host: request.headers.get("host"),
  });
  return NextResponse.redirect(new URL(destination, origin));
}
