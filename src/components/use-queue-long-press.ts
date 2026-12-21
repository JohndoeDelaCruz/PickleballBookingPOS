"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type Point = { x: number; y: number };
type Press = Point & {
  row: HTMLElement;
  playerId: string;
  id: number;
  input: "pointer" | "touch";
  active: boolean;
  moved: boolean;
};
type LiftedRow = Point & { id: string; name: string };

const holdDelay = 400;
const moveTolerance = 9;
const interactive = "button, select, input, textarea, a, [contenteditable], [draggable='true']";

function scrollStep(y: number, top: number, bottom: number) {
  const edge = Math.min(48, (bottom - top) / 3);
  if (y < top + edge) return -Math.ceil((top + edge - y) / 3);
  if (y > bottom - edge) return Math.ceil((y - bottom + edge) / 3);
  return 0;
}

export function useQueueLongPress({ enabled, onLift, onMove, onDrop, onCancel }: {
  enabled: boolean;
  onLift: (row: HTMLElement) => string | undefined;
  onMove: (target: Element | null, y: number) => void;
  onDrop: (target: Element | null, y: number) => void;
  onCancel: () => void;
}) {
  const queueRef = useRef<HTMLDivElement>(null);
  const [lifted, setLifted] = useState<LiftedRow | null>(null);
  const lift = useEffectEvent(onLift);
  const move = useEffectEvent(onMove);
  const drop = useEffectEvent(onDrop);
  const cancel = useEffectEvent(onCancel);

  useEffect(() => {
    if (!enabled || !queueRef.current) return;
    const queue = queueRef.current;

    const listeners = new AbortController();
    const { signal } = listeners;
    let press: Press | null = null;
    let timer = 0;
    let frame = 0;

    function finish(point?: Point) {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      const current = press;
      press = null;
      if (!current?.active) return;
      setLifted(null);
      if (point && current.moved) drop(document.elementFromPoint(point.x, point.y), point.y);
      else cancel();
    }

    function trackDropTarget() {
      if (!press?.active) return;
      const { x, y } = press;
      const target = document.elementFromPoint(x, y);
      const list = target?.closest<HTMLElement>("[data-queue-scroll]");
      const bounds = list?.getBoundingClientRect();
      let scrolledList = false;
      if (list && bounds) {
        const previous = list.scrollTop;
        list.scrollTop += scrollStep(y, Math.max(0, bounds.top), Math.min(window.innerHeight, bounds.bottom));
        scrolledList = list.scrollTop !== previous;
      }
      const queueBounds = queue.getBoundingClientRect();
      if (!scrolledList && x >= queueBounds.left && x <= queueBounds.right) {
        const step = scrollStep(y, 0, window.innerHeight);
        if (step) window.scrollBy({ top: step, behavior: "instant" });
      }
      move(target, y);
      frame = window.requestAnimationFrame(trackDropTarget);
    }

    function start(target: EventTarget | null, point: Point, id: number, input: Press["input"]) {
      if (press || !(target instanceof Element) || target.closest(interactive)) return;
      const row = target.closest<HTMLElement>("[data-queue-player]");
      const playerId = row?.dataset.queuePlayer;
      if (!row || !playerId) return;
      press = { ...point, row, playerId, id, input, active: false, moved: false };
      timer = window.setTimeout(() => {
        if (!press || !press.row.isConnected) return;
        const name = lift(press.row);
        if (!name) return finish();
        press.active = true;
        setLifted({ x: press.x, y: press.y, id: press.playerId, name });
      }, holdDelay);
    }

    function update(event: Event, point: Point) {
      if (!press) return;
      if (press.active) {
        event.preventDefault();
        const firstMove = !press.moved;
        if (firstMove && Math.hypot(point.x - press.x, point.y - press.y) < 4) return;
        Object.assign(press, point);
        press.moved = true;
        setLifted((current) => current && { ...current, ...point });
        if (firstMove) trackDropTarget();
      } else if (Math.hypot(point.x - press.x, point.y - press.y) > moveTolerance) {
        finish();
      }
    }

    queue.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch" && event.isPrimary && event.button === 0) {
        start(event.target, { x: event.clientX, y: event.clientY }, event.pointerId, "pointer");
      }
    }, { signal });
    window.addEventListener("pointermove", (event) => {
      if (press?.input === "pointer" && event.pointerId === press.id) update(event, { x: event.clientX, y: event.clientY });
    }, { signal });
    window.addEventListener("pointerup", (event) => {
      if (press?.input === "pointer" && event.pointerId === press.id) finish({ x: event.clientX, y: event.clientY });
    }, { signal });
    window.addEventListener("pointercancel", (event) => {
      if (press?.input === "pointer" && event.pointerId === press.id) finish();
    }, { signal });

    // Keep swipes native until the hold activates. React's touch listeners are passive.
    window.addEventListener("touchstart", (event) => {
      if (event.touches.length !== 1) return finish();
      const touch = event.changedTouches[0];
      if (event.target instanceof Node && queue.contains(event.target)) {
        start(event.target, { x: touch.clientX, y: touch.clientY }, touch.identifier, "touch");
      }
    }, { signal, passive: true });
    window.addEventListener("touchmove", (event) => {
      if (press?.input !== "touch") return;
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === press?.id);
      if (touch) update(event, { x: touch.clientX, y: touch.clientY });
    }, { signal, passive: false });
    window.addEventListener("touchend", (event) => {
      if (press?.input !== "touch") return;
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === press?.id);
      if (!touch) return;
      if (press.active) event.preventDefault();
      finish({ x: touch.clientX, y: touch.clientY });
    }, { signal, passive: false });
    window.addEventListener("touchcancel", () => {
      if (press?.input === "touch") finish();
    }, { signal });

    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && press) finish();
    }, { signal });
    window.addEventListener("blur", () => finish(), { signal });
    window.addEventListener("scroll", () => {
      if (press && !press.active) finish();
    }, { signal, capture: true });
    queue.addEventListener("contextmenu", (event) => {
      if (press) event.preventDefault();
    }, { signal });

    return () => {
      listeners.abort();
      finish();
    };
  }, [enabled]);

  return { queueRef, lifted };
}
