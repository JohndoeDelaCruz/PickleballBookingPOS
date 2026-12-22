import type { MetadataRoute } from "next";
import { getVenueName } from "@/lib/data";
import { venueLogo } from "@/lib/venue-brand";
import { playerHomePath } from "@/lib/player";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const name = await getVenueName();
  return {
    id: playerHomePath,
    name,
    short_name: name,
    description: "Reserve the resort, book pickleball courts and manage your reservations.",
    start_url: playerHomePath,
    scope: "/",
    display: "standalone",
    background_color: "#f5f5f7",
    theme_color: "#f5f5f7",
    icons: [
      { src: venueLogo.standard, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: venueLogo.large, sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
