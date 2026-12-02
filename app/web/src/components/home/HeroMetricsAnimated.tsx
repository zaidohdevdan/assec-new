"use client";

import * as React from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export function HeroMetricsAnimated() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const hoursRef = React.useRef<HTMLSpanElement>(null);
  const pctRef = React.useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (typeof window === "undefined") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const proxy = { hours: 0, pct: 0 };
      gsap.to(proxy, {
        hours: 24,
        pct: 100,
        duration: 0.9,
        ease: "power2.out",
        onUpdate: () => {
          if (hoursRef.current) {
            hoursRef.current.textContent = `${Math.round(proxy.hours)}h`;
          }
          if (pctRef.current) {
            pctRef.current.textContent = `${Math.round(proxy.pct)}%`;
          }
        },
      });
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="grid grid-cols-3 gap-4 pt-6 border-t border-white/15 w-full">
      <div className="flex flex-col">
        <span
          ref={hoursRef}
          className="text-2xl sm:text-3xl font-extrabold text-[#D4AF37] font-sans tracking-tight tabular-nums"
        >
          24h
        </span>
        <span className="text-xs text-gray-300 font-medium mt-0.5">Plantão Jurídico</span>
      </div>
      <div className="flex flex-col border-l border-white/15 pl-4">
        <span
          ref={pctRef}
          className="text-2xl sm:text-3xl font-extrabold text-white font-sans tracking-tight tabular-nums"
        >
          100%
        </span>
        <span className="text-xs text-gray-300 font-medium mt-0.5">Foco no Servidor</span>
      </div>
      <div className="flex flex-col border-l border-white/15 pl-4">
        <span className="text-2xl sm:text-3xl font-extrabold text-[#D4AF37] font-sans tracking-tight tabular-nums">
          Ceará
        </span>
        <span className="text-xs text-gray-300 font-medium mt-0.5">Capital e Interior</span>
      </div>
    </div>
  );
}
