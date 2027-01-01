"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import { useRef, useState } from "react";
import { isStoredResortPhoto, resortPhotoUrl, type ResortPhoto } from "@/lib/resort-gallery";
import type { IncludedArea } from "@/lib/resort";
import { Modal } from "./modal";
import styles from "./resort-photos.module.css";

export function PackageInclusions({ areas, description }: {
  areas?: IncludedArea[] | null; description?: string | null;
}) {
  if (!areas?.length && !description) return null;
  const photos = areas?.flatMap(({ path, name }) =>
    path ? [{ path, src: resortPhotoUrl(path), alt: name, caption: name }] : []) ?? [];
  return <div className={styles.inclusions}>
    {areas?.length ? <>
      <h3>Included areas</h3>
      <ul>{areas.map(({ name }, i) => <li key={i}>{name}</li>)}</ul>
      <ResortPhotos venueName="included areas" photos={photos} compact />
    </> : null}
    {description && <p>{description}</p>}
  </div>;
}

export function ResortPhotos({ venueName, photos, compact = false }: {
  venueName: string; photos: ResortPhoto[]; compact?: boolean;
}) {
  const [index, setIndex] = useState<number | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  if (!photos.length) return null;
  const current = index === null ? null : photos[index];
  const multiple = photos.length > 1;

  function move(delta: number) {
    setIndex(old => ((old ?? 0) + delta + photos.length) % photos.length);
  }

  return (
    <>
      <div className={compact ? styles.thumbs : styles.strip}>
        {photos.slice(0, compact ? photos.length : 3).map(({ path, src, alt, caption }, i) => (
          <button key={path} type="button" aria-haspopup="dialog" onClick={() => setIndex(i)}
            aria-label={!compact && i === 0 ? "View photos" : `View photo ${i + 1} of ${photos.length}: ${alt || caption || venueName}`}>
            <Image src={src} alt="" fill unoptimized={isStoredResortPhoto(path)}
              sizes={compact ? "112px" : i === 0 ? "(max-width: 680px) 100vw, 60vw" : "(max-width: 680px) 1px, 25vw"}
              loading={!compact && i === 0 ? "eager" : "lazy"} fetchPriority={!compact && i === 0 ? "high" : "auto"} />
            {!compact && i === 0 && <span><Images size={16} aria-hidden="true" /> View photos</span>}
          </button>
        ))}
      </div>
      {current && index !== null && (
        <Modal title={`Photos of ${venueName}`} className={styles.dialog} onClose={() => setIndex(null)}
          onKeyDown={event => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              move(event.key === "ArrowLeft" ? -1 : 1);
            }
          }}>
          <figure className={styles.viewer}>
            <div className={styles.stage}
              onTouchStart={event => {
                const point = event.touches[0];
                touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
              }}
              onTouchEnd={event => {
                if (!touch.current) return;
                const dx = event.changedTouches[0].clientX - touch.current.x;
                const dy = event.changedTouches[0].clientY - touch.current.y;
                touch.current = null;
                if (Math.abs(dx) > Math.max(50, Math.abs(dy))) move(dx < 0 ? 1 : -1);
              }}>
              <Image key={current.path} src={current.src} alt={current.alt === current.caption ? "" : current.alt}
                unoptimized={isStoredResortPhoto(current.path)} fill sizes="(max-width: 980px) 94vw, 920px" />
            </div>
            <figcaption>
              {multiple && <button type="button" aria-label="Previous photo" onClick={() => move(-1)}><ChevronLeft size={21} /></button>}
              <span aria-live="polite" aria-atomic="true">
                {current.caption || current.alt}
                {multiple && <small>{index + 1} of {photos.length}</small>}
              </span>
              {multiple && <button type="button" aria-label="Next photo" onClick={() => move(1)}><ChevronRight size={21} /></button>}
            </figcaption>
          </figure>
        </Modal>
      )}
    </>
  );
}
