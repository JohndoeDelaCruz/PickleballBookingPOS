import { cache } from "react";
import { z } from "zod";
import { createClient } from "./supabase/server";
import { defaultResortPhotos, resortGalleryBucket, resortGallerySchema, type ResortGallery } from "./resort-gallery";

const galleryRowSchema = z.object({
  photos: resortGallerySchema.nullable(),
  revision: z.number().int().nonnegative(),
});

export const getResortGallery = cache(async (): Promise<ResortGallery | null> => {
  try {
    const db = await createClient();
    const { data, error } = await db.from("resort_gallery").select("photos, revision").eq("id", true).single();
    if (error) return null;
    const parsed = galleryRowSchema.safeParse(data);
    if (!parsed.success) return null;
    const { revision, photos } = parsed.data;
    if (photos === null) return { revision, photos: defaultResortPhotos };
    return {
      revision,
      photos: photos.map((photo) => {
        const original = defaultResortPhotos.find(({ path }) => path === photo.path);
        if (original) return { ...original, caption: photo.caption };
        const src = photo.path.startsWith("/") ? photo.path
          : db.storage.from(resortGalleryBucket).getPublicUrl(photo.path).data.publicUrl;
        return { ...photo, src, alt: photo.caption };
      }),
    };
  } catch {
    return null;
  }
});
