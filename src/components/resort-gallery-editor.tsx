"use client";

import Image from "next/image";
import { ArrowDown, ArrowUp, Images, Save, Trash2, Upload } from "lucide-react";
import { useState, useTransition, type ChangeEvent } from "react";
import { saveResortGallery } from "@/app/(workspace)/admin/settings/resort-gallery-actions";
import { encodePhotoDraft } from "@/lib/player-photo";
import {
  isStoredResortPhoto,
  resortGalleryBucket,
  resortGalleryCaptionLimit,
  resortGalleryMaxPhotos,
  type ResortGallery,
  type ResortPhoto,
} from "@/lib/resort-gallery";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "./toast";
import styles from "./resort-gallery-editor.module.css";

type PhotoDraft = ResortPhoto & { blob?: Blob };
const acceptedPhotoTypes = ["image/jpeg", "image/png", "image/webp"];

async function preparePhoto(file: File): Promise<PhotoDraft> {
  if (!acceptedPhotoTypes.includes(file.type) || file.size === 0 || file.size > 12 * 1024 * 1024) {
    throw new Error("Choose a JPG, PNG, or WebP photo up to 12 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Couldn’t prepare the photo.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const prepared = await encodePhotoDraft(canvas, 512 * 1024);
    if (!prepared || !["image/webp", "image/jpeg"].includes(prepared.blob.type)) {
      throw new Error("Couldn’t prepare the photo.");
    }
    return { path: crypto.randomUUID(), src: prepared.preview, blob: prepared.blob, caption: "", alt: "" };
  } finally {
    image.close();
  }
}

export function ResortGalleryEditor({ initial }: { initial: ResortGallery }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState<PhotoDraft[]>(initial.photos);
  const [preparing, setPreparing] = useState(false);
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState("");
  const showToast = useToast();
  const busy = preparing || saving;
  const dirty = draft.length !== saved.photos.length || draft.some((photo, index) =>
    photo.path !== saved.photos[index]?.path || photo.caption !== saved.photos[index]?.caption);

  async function choosePhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || busy) return;
    const room = resortGalleryMaxPhotos - draft.length;
    const added: PhotoDraft[] = [];
    let failed = 0;
    setPreparing(true);
    setError("");
    try {
      for (const file of files.slice(0, room)) {
        try {
          added.push(await preparePhoto(file));
        } catch {
          failed += 1;
        }
      }
      setDraft((old) => [...old, ...added]);
      if (files.length > room) setError(`The gallery holds up to ${resortGalleryMaxPhotos} photos.`);
      else if (failed) setError(`${failed} ${failed === 1 ? "photo couldn’t" : "photos couldn’t"} be added. Choose a JPG, PNG, or WebP photo up to 12 MB.`);
    } finally {
      setPreparing(false);
    }
  }

  function move(index: number, direction: -1 | 1) {
    setDraft((old) => {
      const next = index + direction;
      if (next < 0 || next >= old.length) return old;
      const moved = [...old];
      [moved[index], moved[next]] = [moved[next], moved[index]];
      return moved;
    });
  }

  function save() {
    if (!dirty || busy) return;
    setError("");
    startSaving(async () => {
      const storage = createClient().storage.from(resortGalleryBucket);
      const uploaded: string[] = [];
      const photos: ResortPhoto[] = [];
      try {
        for (const { blob, ...photo } of draft) {
          if (!blob) {
            photos.push({ ...photo, caption: photo.caption.trim() });
            continue;
          }
          const path = `${crypto.randomUUID()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
          uploaded.push(path);
          const upload = await storage.upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false });
          if (upload.error) throw new Error("A photo couldn’t be uploaded. Try saving again.");
          const caption = photo.caption.trim();
          photos.push({ path, src: storage.getPublicUrl(path).data.publicUrl, caption, alt: caption });
        }
        const result = await saveResortGallery(photos.map(({ path, caption }) => ({ path, caption })), saved.revision);
        if (result.revision === undefined) throw new Error(result.error ?? "Couldn’t save the gallery.");
        setSaved({ revision: result.revision, photos });
        setDraft(photos);
      } catch (cause) {
        if (uploaded.length) await storage.remove(uploaded).catch(() => {});
        setError(cause instanceof Error ? cause.message : "Couldn’t save the gallery. Try again.");
        return;
      }
      showToast("Resort photos published.");
      const published = new Set(photos.map(({ path }) => path));
      const removed = saved.photos.map(({ path }) => path).filter((path) => isStoredResortPhoto(path) && !published.has(path));
      if (removed.length) await storage.remove(removed).catch(() => {});
    });
  }

  return (
    <div className="console-panel settings-card">
      <header className="settings-card-heading">
        <span className="settings-card-icon"><Images size={20} aria-hidden="true" /></span>
        <div><h2>Resort photos</h2><p>Used on the landing page and in the resort booking photo gallery.</p></div>
      </header>
      <div className={`settings-card-body ${styles.body}`}>
        <div className={styles.toolbar}>
          <label className={`console-button ${styles.upload}`} data-disabled={busy || draft.length >= resortGalleryMaxPhotos || undefined}>
            <input className="sr-only" type="file" aria-label="Add resort photos" multiple accept={acceptedPhotoTypes.join(",")}
              disabled={busy || draft.length >= resortGalleryMaxPhotos} onChange={choosePhotos} />
            <Upload size={17} aria-hidden="true" /> Add photos
          </label>
          <span role="status">{preparing ? "Preparing photos…" : `${draft.length} / ${resortGalleryMaxPhotos} photos`}</span>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        {draft.length > 0 ? (
          <ol className={styles.photos} role="list" aria-label="Gallery preview in display order">
            {draft.map((photo, index) => (
              <li key={photo.path} className={styles.photo}>
                <div className={styles.preview}>
                  <Image src={photo.src} alt="" fill sizes="(max-width: 640px) 90vw, 315px"
                    unoptimized={Boolean(photo.blob) || isStoredResortPhoto(photo.path)} />
                </div>
                <label className="field">
                  <span>Caption (optional)</span>
                  <input value={photo.caption} maxLength={resortGalleryCaptionLimit} disabled={busy}
                    aria-label={`Caption for photo ${index + 1}`} onChange={(event) => {
                      const caption = event.target.value;
                      setDraft((old) => old.map((item) => item.path === photo.path ? { ...item, caption } : item));
                    }} />
                </label>
                <div className={styles.controls}>
                  <button type="button" className="icon-button" disabled={busy || index === 0}
                    aria-label={`Move photo ${index + 1} earlier`} title="Move earlier" onClick={() => move(index, -1)}><ArrowUp size={17} /></button>
                  <button type="button" className="icon-button" disabled={busy || index === draft.length - 1}
                    aria-label={`Move photo ${index + 1} later`} title="Move later" onClick={() => move(index, 1)}><ArrowDown size={17} /></button>
                  <button type="button" className="icon-button" disabled={busy} aria-label={`Remove photo ${index + 1}`} title="Remove photo"
                    onClick={() => setDraft((old) => old.filter(({ path }) => path !== photo.path))}><Trash2 size={17} /></button>
                </div>
              </li>
            ))}
          </ol>
        ) : <p className={styles.empty}>Add a photo to show the gallery on the site.</p>}
      </div>
      <div className={`settings-save workspace-save-bar ${styles.save}`} data-dirty={dirty || undefined}>
        <span role="status" className="settings-save-state">{saving ? "Publishing photos…" : dirty ? "Unsaved changes" : "Gallery saved"}</span>
        {dirty && <button type="button" className="console-button" disabled={busy} onClick={() => { setDraft(saved.photos); setError(""); }}>Discard changes</button>}
        <button type="button" className="console-button primary" disabled={busy || !dirty} onClick={save}><Save size={16} aria-hidden="true" /> Save photos</button>
      </div>
    </div>
  );
}
