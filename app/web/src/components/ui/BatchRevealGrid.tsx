"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface BatchRevealGridProps {
  children: React.ReactNode;
  className?: string;
  itemSelector?: string;
  triggerKey?: string | number;
}

export function BatchRevealGrid({
  children,
  className = "",
  itemSelector = "[data-batch-item]",
  triggerKey,
}: BatchRevealGridProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!container || typeof window === "undefined") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const items = container.querySelectorAll(itemSelector);
      if (items.length === 0) return;

      gsap.set(items, { opacity: 0, y: 18 });

      ScrollTrigger.batch(items, {
        once: true,
        start: "top 88%",
        onEnter: (batch) =>
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.06,
            ease: "power2.out",
            overwrite: true,
            clearProps: "transform,opacity",
          }),
      });
    },
    { scope: containerRef, dependencies: [triggerKey], revertOnUpdate: true }
  );

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
