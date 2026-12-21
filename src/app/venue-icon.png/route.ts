import sharp from "sharp";
import { getVenueInitial } from "@/lib/venue-brand";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const initial = query.get("initial") ?? "";
  const size = Number(query.get("size"));
  if (initial !== getVenueInitial(initial) || (size !== 192 && size !== 512)) return new Response(null, { status: 404 });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    <rect width="64" height="64" fill="#ff693d"/>
    <text x="32" y="32" dy=".03em" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="42" font-weight="900" fill="#252520">${initial}</text>
  </svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
