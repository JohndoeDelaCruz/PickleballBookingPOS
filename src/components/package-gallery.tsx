"use client";

import Image from "next/image";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Images, Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/booking";
import type { IncludedArea, ResortBooking, ResortPackage } from "@/lib/resort";
import { isStoredResortPhoto, resortPhotoUrl } from "@/lib/resort-gallery";
import { Modal } from "./modal";
import s from "./package-gallery.module.css";

type PackageInfo = Pick<ResortPackage, "name" | "description" | "included_areas" | "exclusions">;
type AreaPhoto = IncludedArea & { path: string };

export function packagePhotos(pkg: PackageInfo) {
  return (pkg.included_areas ?? []).filter((area): area is AreaPhoto => !!area.path);
}

export function PhotoButton({ pkg, onOpen }: { pkg: PackageInfo; onOpen: () => void }) {
  const count = packagePhotos(pkg).length;
  if (!count) return null;
  const label = count === 1 ? "1 photo" : `${count} photos`;
  return <button type="button" className={s.preview} aria-haspopup="dialog"
    aria-label={`${label} of ${pkg.name}`} onClick={onOpen}>
    <span><Images size={15} aria-hidden="true" />{count}<span>{count === 1 ? " photo" : " photos"}</span></span>
  </button>;
}

export function PackageSummary({ pkg, onOpen }: { pkg: PackageInfo; onOpen: (index: number) => void }) {
  const areas = pkg.included_areas ?? [];
  const photos = packagePhotos(pkg);
  if (!areas.length && !pkg.exclusions) return null;
  return <div className={s.summary}>
    {!!areas.length && <>
      <div className={s.head}>
        <strong>Included in your stay</strong>
        {!!photos.length && <button type="button" onClick={() => onOpen(0)} aria-haspopup="dialog">
          View all <ChevronRight size={15} aria-hidden="true" />
        </button>}
      </div>
      {!!photos.length && <div className={s.samples}>
        {photos.slice(0, 4).map(({ path, name }, index) => (
          <button key={path} type="button" aria-haspopup="dialog" onClick={() => onOpen(index)}
            aria-label={index === 3 && photos.length > 4 ? `View ${photos.length - 3} more photos` : `View ${name}`}>
            <Image src={resortPhotoUrl(path)} alt="" fill sizes="100px" unoptimized={isStoredResortPhoto(path)} />
            {index === 3 && photos.length > 4 && <span>+{photos.length - 3}</span>}
          </button>
        ))}
      </div>}
      <p>{Array.from(new Set(areas.map(a => a.name))).join(" · ")}</p>
    </>}
    {pkg.exclusions && <p><b>Not included</b> · {pkg.exclusions}</p>}
  </div>;
}

export function BookedAreas({ booking }: { booking: ResortBooking }) {
  const [photo, setPhoto] = useState<number | null>(null);
  const pkg = { name: booking.package_name, description: booking.package_description ?? "",
    included_areas: booking.included_areas ?? [], exclusions: booking.exclusions ?? "" };
  if (!pkg.included_areas.length && !pkg.exclusions && !pkg.description) return null;
  return <>
    <PackageSummary pkg={pkg} onOpen={setPhoto} />
    {pkg.description && <p className={s.description}>{pkg.description}</p>}
    {photo !== null && <PackageGallery pkg={pkg} start={photo} onClose={() => setPhoto(null)} />}
  </>;
}

export function PackageGallery({ pkg, start, onClose, action }: {
  pkg: PackageInfo;
  start: number;
  onClose: () => void;
  action?: { price: number; selected: boolean; onSelect: () => void; disabled: boolean };
}) {
  const photos = packagePhotos(pkg);
  const [position, setPosition] = useState({ index: start, direction: 1 });
  const [fit, setFit] = useState(false);
  const index = position.index < photos.length ? position.index : 0;
  const current = photos[index];
  const touch = useRef<{ x: number; y: number } | null>(null);
  const film = useRef<HTMLDivElement>(null);
  const multiple = photos.length > 1;
  useEffect(() => {
    const strip = film.current;
    const item = strip?.children[index] as HTMLElement | undefined;
    if (strip && item) strip.scrollLeft = item.offsetLeft - (strip.clientWidth - item.offsetWidth) / 2;
  }, [index]);
  if (!current) return null;

  function move(delta: number) {
    const next = (index + delta + photos.length) % photos.length;
    if (next === index) return;
    setPosition({ index: next, direction: Math.sign(delta) });
  }

  return <Modal title={`Photos of ${pkg.name}`} className={s.dialog} onClose={onClose}
    onKeyDown={event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <div className={s.body}>
      <div className={s.stage} data-fit={fit}
        onTouchStart={event => {
          const point = event.touches[0];
          touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
        }}
        onTouchCancel={() => { touch.current = null; }}
        onTouchEnd={event => {
          if (!touch.current) return;
          const dx = event.changedTouches[0].clientX - touch.current.x;
          const dy = event.changedTouches[0].clientY - touch.current.y;
          touch.current = null;
          if (Math.abs(dx) > Math.max(40, Math.abs(dy))) move(dx < 0 ? 1 : -1);
        }}>
        {photos.map(({ path, name }, i) => {
          const distance = Math.abs(i - index);
          if (distance > 1 && distance < photos.length - 1) return null;
          return <Image key={path} className={s.image} data-back={position.direction < 0}
            aria-hidden={i !== index} alt={i === index ? name : ""} fill sizes="(max-width: 900px) 100vw, 860px"
            src={resortPhotoUrl(path)} loading="eager" fetchPriority={i === index ? "high" : "low"}
            unoptimized={isStoredResortPhoto(path)} />;
        })}
        <span className={s.counter}>{index + 1} / {photos.length}</span>
        <button type="button" className={s.fit} aria-label={fit ? "Fill frame" : "Show whole photo"} onClick={() => setFit(!fit)}>
          {fit ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
        {multiple && <>
          <button type="button" onClick={() => move(-1)} aria-label="Previous photo"><ChevronLeft /></button>
          <button type="button" onClick={() => move(1)} aria-label="Next photo"><ChevronRight /></button>
        </>}
        <div key={index} className={s.caption}>
          <strong>{current.name}</strong>
          {current.caption && <span>{current.caption}</span>}
        </div>
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {index + 1} of {photos.length}. {current.name}. {current.caption}
        </span>
      </div>
      <div className={s.info}>
        {multiple && <div className={s.film} ref={film}>
          {photos.map(({ path, name }, i) => <button type="button" key={path} aria-label={`Show photo ${i + 1}, ${name}`}
            aria-pressed={index === i} onClick={() => move(i - index)}>
            <Image src={resortPhotoUrl(path)} alt="" fill sizes="84px" unoptimized={isStoredResortPhoto(path)} />
          </button>)}
        </div>}
        <h3>{pkg.name}</h3>
        <ul>{Array.from(new Set(pkg.included_areas?.map(a => a.name))).map(name =>
          <li key={name}><Check size={15} aria-hidden="true" />{name}</li>)}</ul>
        {fit && <p className={s.description}><b>{current.name}</b> {current.caption}</p>}
        {pkg.description && <p className={s.description}>{pkg.description}</p>}
        {pkg.exclusions && <p className={s.description}><b>Not included</b> · {pkg.exclusions}</p>}
      </div>
    </div>
    {action && <div className={s.footer}>
      <div><small>Package price</small><strong>{money(action.price)}</strong></div>
      <button type="button" disabled={action.disabled} onClick={action.onSelect}>
        {action.selected ? "Keep selected" : "Select this package"} {action.selected ? <Check /> : <ArrowRight />}
      </button>
    </div>}
  </Modal>;
}
