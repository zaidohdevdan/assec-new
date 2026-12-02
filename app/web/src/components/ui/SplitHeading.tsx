"use client";

import * as React from "react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(SplitText, ScrollTrigger, useGSAP);

interface SplitHeadingProps {
  as?: "h1" | "h2";
  className?: string;
  children: React.ReactNode;
  delay?: number;
  scrollTrigger?: boolean;
}

export function SplitHeading({
  as = "h1",
  className = "",
  children,
  delay = 0,
  scrollTrigger = false,
}: SplitHeadingProps) {
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  useGSAP(
    () => {
      const el = headingRef.current;
      if (!el || typeof window === "undefined") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      SplitText.create(el, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        deepSlice: true,
        onSplit(self) {
          return gsap.from(self.lines, {
            yPercent: 105,
            opacity: 0,
            duration: 0.65,
            stagger: 0.08,
            delay,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: scrollTrigger
              ? {
                  trigger: el,
                  start: "top 85%",
                  once: true,
                }
              : undefined,
          });
        },
      });
    },
    { scope: headingRef }
  );

  const Tag = as;

  return (
    <Tag ref={headingRef} className={className}>
      {children}
    </Tag>
  );
}
