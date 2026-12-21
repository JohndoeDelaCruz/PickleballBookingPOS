import type { MetadataRoute } from "next";
import { getVenueName } from "@/lib/data";
import { getVenueInitial } from "@/lib/venue-brand";
import { playerHomePath } from "@/lib/player";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const name = await getVenueName();
  const initial = encodeURIComponent(getVenueInitial(name));
  return {
    id: playerHomePath,
    name,
    short_name: name,
    description: "Reserve courts, join open play and manage your player profile.",
    start_url: playerHomePath,
    scope: "/",
    display: "standalone",
    background_color: "#f5f4ef",
    theme_color: "#f5f4ef",
    icons: [
      { src: `/venue-icon.png?initial=${initial}&size=192`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/venue-icon.png?initial=${initial}&size=512`, sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
