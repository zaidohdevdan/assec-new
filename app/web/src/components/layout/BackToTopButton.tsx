"use client";

import * as React from "react";
import { ArrowUp } from "lucide-react";

export function BackToTopButton() {
  const handleScrollTop = () => {
    if (typeof window === "undefined") return;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  };

  return (
    <button
      type="button"
      onClick={handleScrollTop}
      aria-label="Voltar ao topo da página"
      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 hover:text-accent border border-white/10 hover:border-[#D4AF37]/40 text-xs font-semibold transition-[color,background-color,border-color,transform] duration-150 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <ArrowUp className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
      <span>Topo</span>
    </button>
  );
}
