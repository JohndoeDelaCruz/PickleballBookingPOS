"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/data";
import { resortGallerySchema } from "@/lib/resort-gallery";
import { createClient } from "@/lib/supabase/server";

export async function saveResortGallery(photos: unknown, expectedRevision: number) {
  const { user, role } = await getSession();
  if (!user || (role !== "owner" && role !== "manager")) return { error: "Only owners and managers can edit the gallery." };
  const parsed = resortGallerySchema.safeParse(photos);
  if (!parsed.success || !Number.isInteger(expectedRevision) || expectedRevision < 0 || expectedRevision > 2147483647) {
    return { error: "Check the gallery photos and captions before saving." };
  }
  const db = await createClient();
  const { data, error } = await db.rpc("save_resort_gallery", { p_photos: parsed.data, p_expected_revision: expectedRevision });
  if (error?.code === "40001") return { error: "Someone else saved the gallery. Reload Venue Settings before making further changes." };
  if (error || typeof data !== "number") return { error: "Couldn’t save the gallery. Try again." };

  revalidatePath("/");
  revalidatePath("/resort");
  revalidatePath("/admin/settings");
  return { revision: data };
}
