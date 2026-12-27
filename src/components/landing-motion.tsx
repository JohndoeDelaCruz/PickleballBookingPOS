"use client";
import { useRef, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { createLandingSmoothScroll } from "@/lib/landing-scroll";
import { prepareLandingStart } from "@/lib/landing-startup";
import layout from "./player-page.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

export function LandingMotion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      if (!root.current) return;
      prepareLandingStart();
      const element = root.current;
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const destroySmoothScroll = createLandingSmoothScroll();
        gsap.from(element.querySelectorAll("[data-title-word]"), {
          y: 12, duration: 0.65, stagger: 0.08, ease: "power3.out", clearProps: "transform",
        });
        return destroySmoothScroll;
      });
      return () => media.revert();
    },
    { scope: root },
  );
  return (
    <main id="main" className={`${layout.page} club-editorial`} ref={root}>
      {children}
    </main>
  );
}
