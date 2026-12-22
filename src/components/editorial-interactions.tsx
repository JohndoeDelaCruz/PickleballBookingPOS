"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
} from "lucide-react";
import { money } from "@/lib/booking";
import { Starburst } from "./starburst";

export function ClubMarquee({ venueName }: { venueName: string }) {
  const section = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={section}
      className="club-marquee"
      aria-label={`The ${venueName} spirit`}
      data-paused={!inView}
    >
      <div className="club-marquee-window">
        <div className="club-marquee-track">
          {[0, 1].map((copy) => (
            <div
              className="club-marquee-group"
              key={copy}
              aria-hidden={copy === 1 ? true : undefined}
            >
              {["Private getaways.", "Special occasions.", "Pickleball games."].map((line) => (
                <span className="club-marquee-phrase" key={line}>
                  {line}
                  <Starburst className="club-marquee-star" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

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
      <div className="play-selector-heading" data-slide="left">
        <h2>
          Pickleball at
          <br />
          the resort.
        </h2>
        <p>
          Reserve a court with your group{" "}
          <br />
          or join an open-play session.
        </p>
      </div>
      <div className="play-options" data-slide="right">
        <div className="play-tabs" role="tablist" aria-label="Ways to play">
          {[
            ["court", "01", "Your court. Your crew."],
            ["open", "02", "A game. A few new faces."],
          ].map(([key, n, label]) => (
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
              <span>{n}</span>
              <strong>{label}</strong>
              <span className="play-tab-mark">
                {choice === key ? <ArrowUpRight size={22} /> : <span>+</span>}
              </span>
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
          <span className="editorial-label">
            {choice === "court"
              ? "PRIVATE COURT RESERVATION"
              : "SHARED OPEN-PLAY SESSION"}
          </span>
          <h3>
            {choice === "court" ? (
              <>
                A little friendly
                <br />
                competition.
              </>
            ) : (
              <>
                New partners.
                <br />
                <em>Same good feeling.</em>
              </>
            )}
          </h3>
          {choice === "open" && (
            <p>
              Join a shared session, rotate between games, and find your next
              favourite doubles partner. Pick a date to see the sessions.
            </p>
          )}
          <div className="play-detail-bottom">
            <div className={`play-rate${scheduleConfigured ? " is-scheduled" : ""}`}>
              <strong>
                {scheduleConfigured
                  ? "By session"
                  : money(choice === "court" ? courtRate : openRate)}
                {!scheduleConfigured && (
                  <span className="play-rate-unit">
                    {choice === "court" ? " / hour" : " / player"}
                  </span>
                )}
              </strong>
              <span>
                {scheduleConfigured
                  ? "See the calendar for current rates"
                  : choice === "court"
                    ? "Starting rate · per court"
                    : "Per session"}
              </span>
            </div>
            <Link
              className="editorial-text-link"
              href={choice === "court" ? "/book" : "/book?play=open"}
            >
              Let’s play <ArrowUpRight size={20} />
            </Link>
          </div>
          <p className="play-policy">
            <Check size={12} /> 50% reservation fee or full payment · Verified
            by our team
          </p>
          {!ready && (
            <small className="editorial-sample">
              Presentation rates. Final schedules and pricing will be set by the
              venue.
            </small>
          )}
        </div>
      </div>
    </section>
  );
}

const frames = [
  {
    src: "/images/casa-poolside.webp",
    alt: "Swimming pool and shaded outdoor table at Casa Anastacia",
    n: "01",
    title: "A day by the pool.",
    category: "THE POOL",
  },
  {
    src: "/images/casa-master-bedroom.webp",
    alt: "Private bedroom with a large bed and windows overlooking the pool",
    n: "02",
    title: "Rest with a poolside view.",
    category: "THE MASTER ROOM",
  },
  {
    src: "/images/casa-recreation.webp",
    alt: "Covered recreation area with a billiards table, bar, and group seating",
    n: "03",
    title: "Space to celebrate together.",
    category: "THE RECREATION AREA",
  },
  {
    src: "/images/casa-court-evening.webp",
    alt: "Floodlit green pickleball court with white lines and tropical greenery",
    n: "04",
    title: "Good games after sunset.",
    category: "THE COURT",
  },
  {
    src: "/images/casa-barkada-room.webp",
    alt: "Group bedroom with bunk beds and space for an overnight stay",
    n: "05",
    title: "Stay over with the whole crew.",
    category: "THE BARKADA ROOM",
  },
  {
    src: "/images/casa-dining-kitchen.webp",
    alt: "Indoor dining table beside the resort's fully furnished kitchen",
    n: "06",
    title: "Share a meal and a good story.",
    category: "THE KITCHEN & DINING",
  },
  {
    src: "/images/casa-court-building.webp",
    alt: "The warmly illuminated resort building behind the pickleball court",
    n: "07",
    title: "More time together.",
    category: "THE RESORT",
  },
];
export function CourtsideJournal({ venueName }: { venueName: string }) {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const position = useRef(frames.length);
  const step = useRef(0);
  const pointerDown = useRef(false);
  const entered = useRef(false);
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
    if (!el || !root) return;
    let settleTimer: ReturnType<typeof setTimeout>;
    const settle = () => {
      if (!step.current || pointerDown.current) return;
      const nearest = Math.round(el.scrollLeft / step.current);
      const real = ((nearest % frames.length) + frames.length) % frames.length;
      position.current = frames.length + real;
      if (nearest < frames.length || nearest >= frames.length * 2) {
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
      position.current = frames.length + ((position.current % frames.length) + frames.length) % frames.length;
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
  }, []);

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
    if (!inView) {
      entered.current = false;
      return;
    }
    if (focused || dragging || reducedMotion) return;
    // Begin as the photos approach the screen, rather than waiting a full
    // interval after they appear. Keep the usual interval after interactions.
    if (!entered.current) {
      entered.current = true;
      if (document.visibilityState === "visible") move(1);
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") move(1);
    }, 2500);
    return () => clearInterval(timer);
  }, [inView, focused, dragging, reducedMotion]);

  return (
    <section className="courtside-journal" id="journal" ref={section}
      aria-roledescription="carousel" aria-labelledby={`${id}-heading`}
      onFocusCapture={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}>
      <div className="journal-heading" data-slide="left">
        <div>
          <h2 id={`${id}-heading`}>
            Around the resort.
          </h2>
        </div>
        <div className="journal-controls">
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
        </div>
      </div>
      <div
        ref={track}
        id={`${id}-track`}
        className="journal-track"
        data-slide="up"
        data-lenis-prevent
        onPointerDown={() => { pointerDown.current = true; setDragging(true); }}
        onPointerUp={() => { pointerDown.current = false; setDragging(false); }}
        onPointerCancel={() => { pointerDown.current = false; setDragging(false); }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }}
        tabIndex={0}
        role="group"
        aria-label="Resort photo gallery"
      >
        {[0, 1, 2].flatMap((copy) => frames.map((frame) => (
          <article className="journal-frame" key={`${copy}-${frame.n}`}
            aria-hidden={copy !== 1 ? true : undefined} role="group" aria-roledescription="slide"
            aria-label={frame.category}>
            <div className="journal-image">
              <Image
                src={frame.src}
                alt={copy === 1 ? frame.alt : ""}
                fill
                sizes="(max-width: 600px) 83vw, (max-width: 850px) 49vw, 30vw"
              />
              <span>{frame.n} / {venueName}</span>
            </div>
            <div className="journal-caption">
              <span>{frame.category}</span>
              <h3>{frame.title}</h3>
              <ArrowUpRight size={20} />
            </div>
          </article>
        )))}
      </div>
    </section>
  );
}
