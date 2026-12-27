"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Pause,
  Play,
} from "lucide-react";
import { money } from "@/lib/booking";
import { isStoredResortPhoto, type ResortPhoto } from "@/lib/resort-gallery";

export function PlaySelector({
  courtRate,
  openRate,
  ready,
  scheduleConfigured,
}: {
  courtRate: number;
  openRate: number;
  ready: boolean;
  scheduleConfigured: boolean;
}) {
  const [choice, setChoice] = useState<"court" | "open">("court");
  const id = useId();
  return (
    <section className="play-selector" id="play">
      <div className="play-photo">
        <Image src="/images/casa-court-evening.webp" fill sizes="(max-width: 760px) 94vw, 46vw"
          alt="The pickleball court lit up for evening games" />
      </div>
      <div className="play-options">
        <h2>Pickleball at the <em>resort</em></h2>
        <div className="play-tabs" role="tablist" aria-label="Ways to play">
          {[
            ["court", "Private court"],
            ["open", "Open play"],
          ].map(([key, label]) => (
            <button
              id={`${id}-${key}`}
              key={key}
              type="button"
              role="tab"
              aria-selected={choice === key}
              aria-controls={`${id}-panel`}
              tabIndex={choice === key ? 0 : -1}
              onKeyDown={(e) => {
                if (
                  ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                ) {
                  e.preventDefault();
                  const next =
                    e.key === "Home"
                      ? "court"
                      : e.key === "End"
                        ? "open"
                        : choice === "court"
                          ? "open"
                          : "court";
                  setChoice(next);
                  document.getElementById(`${id}-${next}`)?.focus();
                }
              }}
              onClick={() => setChoice(key as "court" | "open")}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-${choice}`}
          className="play-option-detail"
          key={choice}
        >
          <p>{choice === "court"
            ? "Reserve the court for your group. Choose a date and the hours you want to play."
            : "Join a shared session, meet other players and rotate between games."}</p>
          <strong>{scheduleConfigured
            ? "See the calendar for current rates."
            : choice === "court" ? `From ${money(courtRate)} per court per hour` : `${money(openRate)} per player`}</strong>
          {!ready && <small>Sample rates. The venue will confirm pricing.</small>}
          <p>Pay a 50% reservation fee or the full amount. Our team verifies your payment.</p>
          <div>
            <Link className="landing-action" href={choice === "court" ? "/book" : "/book?play=open"}>
              {choice === "court" ? "Reserve a court" : "Join open play"} <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/court-rules">Court rules</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CourtsideJournal({ venueName, photos, heroPhoto }: {
  venueName: string;
  photos: ResortPhoto[];
  heroPhoto: { src: string; sizes: string };
}) {
  const count = photos.length;
  const loop = count > 1;
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const position = useRef(count);
  const step = useRef(0);
  const pointerDown = useRef(false);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [inView, setInView] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const id = useId();

  // Duplicate strips keep the next image ready at either end. After scrolling
  // settles, move to its identical position in the middle strip invisibly.
  useEffect(() => {
    const el = track.current;
    const root = section.current;
    if (!loop || !el || !root) return;
    let settleTimer: ReturnType<typeof setTimeout>;
    const settle = () => {
      if (!step.current || pointerDown.current) return;
      const nearest = Math.round(el.scrollLeft / step.current);
      const real = ((nearest % count) + count) % count;
      position.current = count + real;
      if (nearest < count || nearest >= count * 2) {
        el.scrollTo({ left: position.current * step.current, behavior: "instant" });
      }
    };
    const onScroll = () => {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 180);
    };
    const measure = () => {
      const card = el.firstElementChild as HTMLElement | null;
      if (!card) return;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      step.current = card.getBoundingClientRect().width + gap;
      position.current = count + ((position.current % count) + count) % count;
      el.scrollTo({ left: position.current * step.current, behavior: "instant" });
    };
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(motion.matches);
    updateMotion();
    motion.addEventListener("change", updateMotion);
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const visibility = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: "180px 0px",
      threshold: 0,
    });
    visibility.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    measure();
    return () => {
      clearTimeout(settleTimer);
      resize.disconnect();
      visibility.disconnect();
      motion.removeEventListener("change", updateMotion);
      el.removeEventListener("scroll", onScroll);
    };
  }, [count, loop]);

  function move(direction: number) {
    const el = track.current;
    if (!el || !step.current) return;
    position.current += direction;
    el.scrollTo({
      left: position.current * step.current,
      behavior: reducedMotion ? "instant" : "smooth",
    });
  }

  useEffect(() => {
    if (!inView || !loop || focused || dragging || paused || hovered || reducedMotion) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") move(1);
    }, 5500);
    return () => clearInterval(timer);
  }, [inView, paused, hovered, focused, dragging, reducedMotion, loop]);

  return (
    <section className="courtside-journal" id="journal" ref={section}
      data-single={count === 1 || undefined}
      data-pair={count === 2 || undefined}
      aria-roledescription={loop ? "carousel" : undefined} aria-labelledby={`${id}-heading`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}>
      <div className="journal-heading">
        <div>
          <h2 id={`${id}-heading`}>
            Around the <em>resort</em>
          </h2>
        </div>
        {loop && <div className="journal-controls">
          {!reducedMotion && (
            <button type="button" aria-label={paused ? "Resume slideshow" : "Pause slideshow"}
              onClick={() => setPaused(!paused)}>
              {paused ? <Play size={17} /> : <Pause size={17} />}
            </button>
          )}
          <button
            type="button"
            aria-label="Previous resort photo"
            aria-controls={`${id}-track`}
            onClick={() => move(-1)}
          >
            <ArrowLeft size={19} />
          </button>
          <button
            type="button"
            aria-label="Next resort photo"
            aria-controls={`${id}-track`}
            onClick={() => move(1)}
          >
            <ArrowRight size={19} />
          </button>
        </div>}
      </div>
      {count > 0 ? <div
        ref={track}
        id={`${id}-track`}
        className="journal-track"
        data-lenis-prevent
        onPointerDown={() => { pointerDown.current = true; setDragging(true); }}
        onPointerUp={() => { pointerDown.current = false; setDragging(false); }}
        onPointerCancel={() => { pointerDown.current = false; setDragging(false); }}
        onKeyDown={(event) => {
          if (!loop || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }}
        tabIndex={loop ? 0 : undefined}
        role="group"
        aria-label="Resort photo gallery"
      >
        {(loop ? [0, 1, 2] : [1]).flatMap((copy) => photos.map((photo, index) => (
          <article className="journal-frame" key={`${copy}-${photo.path}`}
            aria-hidden={copy !== 1 ? true : undefined} role="group" aria-roledescription={loop ? "slide" : undefined}
            aria-label={photo.category || photo.caption || `Photo ${index + 1}`}>
            <div className="journal-image">
              <Image
                src={photo.src}
                loading={photo.src === heroPhoto.src ? "eager" : "lazy"}
                alt={copy === 1 && photo.alt !== photo.caption ? photo.alt : ""}
                unoptimized={isStoredResortPhoto(photo.path)}
                fill
                sizes={photo.src === heroPhoto.src
                  ? heroPhoto.sizes
                  : !loop ? "(max-width: 1400px) 94vw, 1320px"
                    : `(max-width: 700px) 83vw, (max-width: 900px) 49vw, ${count === 2 ? "47vw" : "31vw"}`}
              />
              <span>{String(index + 1).padStart(2, "0")} / {venueName}</span>
            </div>
            {(photo.category || photo.caption) && <div className="journal-caption">
              {photo.category && <span>{photo.category}</span>}
              {photo.caption && <h3>{photo.caption}</h3>}
            </div>}
          </article>
        )))}
      </div> : <p className="journal-empty">Resort photos coming soon.</p>}
    </section>
  );
}
