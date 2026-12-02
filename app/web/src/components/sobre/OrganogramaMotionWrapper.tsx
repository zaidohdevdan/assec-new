"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface OrganogramaMotionWrapperProps {
  children: React.ReactNode;
}

export function OrganogramaMotionWrapper({ children }: OrganogramaMotionWrapperProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!container || typeof window === "undefined") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const lines = container.querySelectorAll("[data-org-line]");
      lines.forEach((line) => {
        gsap.fromTo(
          line,
          { scaleY: 0, transformOrigin: "top center" },
          {
            scaleY: 1,
            duration: 0.45,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: line,
              start: "top 88%",
              once: true,
            },
          }
        );
      });

      const levels = container.querySelectorAll("[data-org-level]");
      levels.forEach((level) => {
        gsap.fromTo(
          level,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.5,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: level,
              start: "top 86%",
              once: true,
            },
          }
        );
      });
    },
    { scope: containerRef }
  );

  return <div ref={containerRef}>{children}</div>;
}
