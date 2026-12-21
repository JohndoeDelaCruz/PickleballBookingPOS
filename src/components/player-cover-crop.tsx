"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { playerPhotoSettings } from "@/lib/player";
import { encodePhotoDraft, type PhotoDraft } from "@/lib/player-photo";
import { Modal } from "./modal";
import styles from "./player.module.css";

type Point = { x: number; y: number };
type Crop = Point & { zoom: number };

const { width, height, maxUploadBytes, background } = playerPhotoSettings.cover;
const maxZoom = 6;
const centeredCrop = { x: 0, y: 0, zoom: 1 };
const arrowOffsets: Record<string, Point> = {
  ArrowLeft: { x: -24, y: 0 },
  ArrowRight: { x: 24, y: 0 },
  ArrowUp: { x: 0, y: -24 },
  ArrowDown: { x: 0, y: 24 },
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function scaledImage(image: HTMLImageElement, zoom: number) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * zoom;
  return { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
}

function moveCrop(image: HTMLImageElement, crop: Crop, zoom: number, from: Point, to: Point): Crop {
  const size = scaledImage(image, zoom);
  const scale = zoom / crop.zoom;
  const maxX = Math.max(0, (size.width - width) / 2);
  const maxY = Math.max(0, (size.height - height) / 2);
  return {
    x: clamp(to.x + (crop.x - from.x) * scale, -maxX, maxX),
    y: clamp(to.y + (crop.y - from.y) * scale, -maxY, maxY),
    zoom,
  };
}

function pointerCenter(first: Point, second?: Point) {
  if (!second) return { ...first, distance: 0 };
  return {
    x: (first.x + second.x) / 2,
    y: (first.y + second.y) / 2,
    distance: Math.hypot(first.x - second.x, first.y - second.y),
  };
}

export function PlayerCoverCrop({ file, onCancel, onApply }: {
  file: File;
  onCancel: () => void;
  onApply: (photo: PhotoDraft) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const request = useRef<AbortController | null>(null);
  const instructionsId = useId();
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<Crop>(centeredCrop);
  const [error, setError] = useState<string | null>(null);
  const [applying, startApplying] = useTransition();

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const url = URL.createObjectURL(file);
    const selected = new Image();
    selected.src = url;
    selected.decode().then(() => {
      if (!controller.signal.aborted) setImage(selected);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("We couldn’t open that cover photo. Try a JPEG, PNG, or WebP image.");
      }
    });
    return () => {
      controller.abort();
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useLayoutEffect(() => {
    if (!image) return;
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const size = scaledImage(image, crop.zoom);
    context.clearRect(0, 0, width, height);
    context.drawImage(image, (width - size.width) / 2 + crop.x, (height - size.height) / 2 + crop.y,
      size.width, size.height);
  }, [crop, image]);

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    const active = pointers.current;
    if (applying || event.button !== 0 || active.size >= 2) return;
    const { pointerId, clientX, clientY, currentTarget } = event;
    active.set(pointerId, { x: clientX, y: clientY });
    currentTarget.setPointerCapture(pointerId);
  }

  function drag(event: PointerEvent<HTMLCanvasElement>) {
    const active = pointers.current;
    const previous = active.get(event.pointerId);
    if (!image || applying || !previous) return;
    const other = [...active.values()].find((point) => point !== previous);
    const next = { x: event.clientX, y: event.clientY };
    const from = pointerCenter(previous, other);
    const to = pointerCenter(next, other);
    active.set(event.pointerId, next);
    const bounds = event.currentTarget.getBoundingClientRect();
    const inFrame = (point: Point) => ({
      x: (point.x - bounds.left) * width / bounds.width - width / 2,
      y: (point.y - bounds.top) * height / bounds.height - height / 2,
    });
    const zoomChange = from.distance > 0 ? to.distance / from.distance : 1;
    setCrop((current) => moveCrop(image, current, clamp(current.zoom * zoomChange, 1, maxZoom), inFrame(from), inFrame(to)));
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(event.pointerId);
  }

  function nudge(event: KeyboardEvent<HTMLCanvasElement>) {
    const offset = arrowOffsets[event.key];
    if (!image || applying || !offset) return;
    event.preventDefault();
    setCrop((current) => moveCrop(image, current, current.zoom, centeredCrop, offset));
  }

  function cancel() {
    request.current?.abort();
    onCancel();
  }

  function apply() {
    const preview = canvas.current;
    const signal = request.current?.signal;
    if (!preview || !signal || applying) return;
    setError(null);
    startApplying(async () => {
      try {
        const photo = await encodePhotoDraft(preview, maxUploadBytes, background);
        if (signal.aborted) return;
        if (photo) {
          onApply(photo);
          return;
        }
      } catch {
        if (signal.aborted) return;
      }
      setError("We couldn’t prepare this crop. Try again or choose another image.");
    });
  }

  return (
    <Modal title="Crop cover photo" onClose={cancel} className={styles.coverCropDialog}
      headerDetails={<p className={styles.coverCropDetails}>{width} × {height} px</p>}>
      {image ? (
        <>
          <p id={instructionsId} className={styles.coverCropInstructions}>
            Drag or use the arrow keys to reposition. Pinch or use the slider to zoom.
          </p>
          <canvas ref={canvas} className={styles.coverCropPreview} width={width} height={height} style={{ backgroundColor: background }}
            tabIndex={0} aria-label="Cover photo crop preview" aria-describedby={instructionsId}
            onKeyDown={nudge} onPointerDown={startDrag} onPointerMove={drag}
            onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} />
          <label className={styles.coverCropZoom}>
            <span>Zoom</span>
            <input type="range" min={1} max={maxZoom} step={0.01} value={crop.zoom} disabled={applying}
              aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
              onChange={(event) => {
                const zoom = event.currentTarget.valueAsNumber;
                setCrop((current) => moveCrop(image, current, zoom, centeredCrop, centeredCrop));
              }} />
          </label>
        </>
      ) : !error && <p role="status">Opening cover photo…</p>}
      {error && <p role="alert" className={styles.coverCropError}>{error}</p>}
      <div className={styles.coverCropActions}>
        <button type="button" className="button button-outline button-small" onClick={cancel}>Cancel</button>
        <button type="button" className="button button-dark button-small" disabled={!image || applying} onClick={apply}>
          {applying ? "Applying…" : "Apply crop"}
        </button>
      </div>
    </Modal>
  );
}
