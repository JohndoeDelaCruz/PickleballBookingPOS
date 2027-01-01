import { z } from "zod";

export const resortGalleryBucket = "resort-gallery";
export const resortGalleryMaxPhotos = 16;
export const resortGalleryCaptionLimit = 120;

const storedPhotoPath = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(webp|jpg)$/;
const localPhotoPath = /^\/images\/casa-[a-z-]+\.webp$/;
export const resortPhotoPath = z.string().refine((path) => localPhotoPath.test(path) || storedPhotoPath.test(path));

export const resortGallerySchema = z.array(z.object({
  path: resortPhotoPath,
  caption: z.string().trim().max(resortGalleryCaptionLimit),
})).max(resortGalleryMaxPhotos).refine((photos) => new Set(photos.map(({ path }) => path)).size === photos.length);

export type ResortGalleryPhoto = z.infer<typeof resortGallerySchema>[number];
export type ResortPhoto = ResortGalleryPhoto & { src: string; alt: string; category?: string };
export type ResortGallery = { photos: ResortPhoto[]; revision: number };

export function isStoredResortPhoto(path: string) {
  return storedPhotoPath.test(path);
}

export function resortPhotoUrl(path: string) {
  if (!isStoredResortPhoto(path)) return path;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${resortGalleryBucket}/${path}`;
}

export const defaultResortPhotos: ResortPhoto[] = [
  {
    src: "/images/casa-poolside.webp",
    alt: "Swimming pool and shaded outdoor table at Casa Anastacia",
    caption: "A day by the pool.",
    category: "THE POOL",
  },
  {
    src: "/images/casa-master-bedroom.webp",
    alt: "Private bedroom with a large bed and windows overlooking the pool",
    caption: "Rest with a poolside view.",
    category: "THE MASTER ROOM",
  },
  {
    src: "/images/casa-recreation.webp",
    alt: "Covered recreation area with a billiards table, bar, and group seating",
    caption: "Space to celebrate together.",
    category: "THE RECREATION AREA",
  },
  {
    src: "/images/casa-court-evening.webp",
    alt: "Floodlit green pickleball court with white lines and tropical greenery",
    caption: "Good games after sunset.",
    category: "THE COURT",
  },
  {
    src: "/images/casa-barkada-room.webp",
    alt: "Group bedroom with bunk beds and space for an overnight stay",
    caption: "Stay over with the whole crew.",
    category: "THE BARKADA ROOM",
  },
  {
    src: "/images/casa-dining-kitchen.webp",
    alt: "Indoor dining table beside the resort's fully furnished kitchen",
    caption: "Share a meal and a good story.",
    category: "THE KITCHEN & DINING",
  },
  {
    src: "/images/casa-court-building.webp",
    alt: "The warmly illuminated resort building behind the pickleball court",
    caption: "More time together.",
    category: "THE RESORT",
  },
].map((photo) => ({ ...photo, path: photo.src }));
