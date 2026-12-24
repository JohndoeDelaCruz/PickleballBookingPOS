"use client";

import Image from "next/image";
import { Images } from "lucide-react";
import { useState } from "react";
import { isStoredResortPhoto, type ResortPhoto } from "@/lib/resort-gallery";
import { Modal } from "./modal";
import styles from "./resort-booking.module.css";

export function ResortPhotos({ venueName, photos }: { venueName: string; photos: ResortPhoto[] }) {
  const [open, setOpen] = useState(false);
  if (!photos.length) return null;
  return (
    <>
      <button type="button" className={styles.photosButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Images size={17} aria-hidden="true" /> View photos
      </button>
      {open && (
        <Modal title={`Photos of ${venueName}`} className={styles.photosDialog} onClose={() => setOpen(false)}>
          <div className={styles.photoGrid}>
            {photos.map(({ path, src, alt, caption }) => (
              <figure key={path}>
                <div><Image src={src} alt={alt === caption ? "" : alt} unoptimized={isStoredResortPhoto(path)} fill sizes="(max-width: 520px) 90vw, 340px" /></div>
                {caption && <figcaption>{caption}</figcaption>}
              </figure>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
