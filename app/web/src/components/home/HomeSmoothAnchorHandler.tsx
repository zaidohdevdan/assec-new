"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

gsap.registerPlugin(ScrollToPlugin);

const HOME_ANCHORS = new Set(["#pre-associacao", "#beneficios", "#assessoria-juridica"]);

export function HomeSmoothAnchorHandler() {
  React.useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;

      const hash = anchor.getAttribute("href");
      if (!hash || !HOME_ANCHORS.has(hash)) return;

      const destEl = document.querySelector(hash);
      if (!destEl) return;

      e.preventDefault();

      const headerHeight =
        document.querySelector("header")?.getBoundingClientRect().height ?? 80;
      const offsetY = headerHeight + 12;
      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      gsap.to(window, {
        duration: prefersReduced ? 0 : 0.75,
        scrollTo: { y: destEl, offsetY },
        ease: "power3.out",
        overwrite: "auto",
      });

      window.history.replaceState(null, "", hash);
    };

    document.addEventListener("click", handleClick);
    return () => {
      document.removeEventListener("click", handleClick);
    };
  }, []);

  return null;
}
