"use client";

import Image from "next/image";
import { Images } from "lucide-react";
import { useState } from "react";
import { Modal } from "./modal";
import styles from "./resort-booking.module.css";

const photos = [
  { file: "casa-poolside", label: "Pool and outdoor seating" },
  { file: "casa-recreation", label: "Recreation area" },
  { file: "casa-dining-kitchen", label: "Kitchen and dining area" },
  { file: "casa-master-bedroom", label: "Private bedroom" },
  { file: "casa-barkada-room", label: "Group bedroom" },
  { file: "casa-court-evening", label: "Pickleball court" },
];

export function ResortPhotos({ venueName }: { venueName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.photosButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Images size={17} aria-hidden="true" /> View photos
      </button>
      {open && (
        <Modal title={`Photos of ${venueName}`} className={styles.photosDialog} onClose={() => setOpen(false)}>
          <div className={styles.photoGrid}>
            {photos.map(({ file, label }) => (
              <figure key={file}>
                <div><Image src={`/images/${file}.webp`} alt="" fill sizes="(max-width: 520px) 90vw, 340px" /></div>
                <figcaption>{label}</figcaption>
              </figure>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
