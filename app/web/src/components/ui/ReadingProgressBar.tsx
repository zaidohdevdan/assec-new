"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface ReadingProgressBarProps {
  targetSelector?: string;
}

export function ReadingProgressBar({ targetSelector }: ReadingProgressBarProps) {
  const barRef = React.useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const bar = barRef.current;
    if (!bar || typeof window === "undefined") return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = targetSelector
      ? document.querySelector(targetSelector)
      : document.documentElement;

    gsap.fromTo(
      bar,
      { scaleX: 0 },
      {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          trigger: target ?? document.documentElement,
          start: "top top",
          end: "bottom bottom",
          scrub: prefersReduced ? true : 0.15,
        },
      }
    );
  });

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[3px] z-[60] pointer-events-none"
    >
      <div
        ref={barRef}
        className="h-full w-full bg-gradient-to-r from-[#B8960C] via-[#D4AF37] to-[#F0C75E] origin-left scale-x-0 shadow-[0_0_8px_rgba(212,175,55,0.45)]"
      />
    </div>
  );
}
