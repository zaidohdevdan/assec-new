"use client";

import * as React from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export function WhatsAppButton() {
  const [cookieBannerOpen, setCookieBannerOpen] = React.useState(false);
  const [pwaBannerOpen, setPwaBannerOpen] = React.useState(false);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLAnchorElement>(null);
  const iconRef = React.useRef<SVGSVGElement>(null);
  const ringOneRef = React.useRef<HTMLSpanElement>(null);
  const ringTwoRef = React.useRef<HTMLSpanElement>(null);

  const sonarTlRef = React.useRef<gsap.core.Timeline | null>(null);
  const nudgeTlRef = React.useRef<gsap.core.Timeline | null>(null);
  const quickXRef = React.useRef<gsap.QuickToFunc | null>(null);
  const quickYRef = React.useRef<gsap.QuickToFunc | null>(null);

  React.useEffect(() => {
    const handleCookieBanner = (e: Event) => {
      const customEvent = e as CustomEvent<{ open?: boolean }>;
      setCookieBannerOpen(!!customEvent.detail?.open);
    };
    const handlePwaBanner = (e: Event) => {
      const customEvent = e as CustomEvent<{ open?: boolean }>;
      setPwaBannerOpen(!!customEvent.detail?.open);
    };

    window.addEventListener("assec:cookie-banner", handleCookieBanner);
    window.addEventListener("assec:pwa-banner", handlePwaBanner);

    if (document.documentElement.getAttribute("data-cookie-banner") === "open") {
      setCookieBannerOpen(true);
    }
    if (document.documentElement.getAttribute("data-pwa-banner") === "open") {
      setPwaBannerOpen(true);
    }

    return () => {
      window.removeEventListener("assec:cookie-banner", handleCookieBanner);
      window.removeEventListener("assec:pwa-banner", handlePwaBanner);
    };
  }, []);

  useGSAP(
    () => {
      const button = buttonRef.current;
      const icon = iconRef.current;
      const ringOne = ringOneRef.current;
      const ringTwo = ringTwoRef.current;
      if (!button || !icon || typeof window === "undefined") return;

      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;

      if (prefersReduced) {
        gsap.set(button, { opacity: 1, scale: 1, x: 0, y: 0 });
        return;
      }

      // 1. Entrada suave sem competir com o LCP inicial
      gsap.fromTo(
        button,
        { opacity: 0, scale: 0.78, y: 14 },
        {
          opacity: 1,
          scale: 1,
          y: 0,
          duration: 0.55,
          delay: 0.35,
          ease: "back.out(1.4)",
          clearProps: "opacity",
        }
      );

      // 2. Pulso concêntrico discreto (GPU: transform + opacity)
      if (ringOne && ringTwo) {
        const sonarTl = gsap.timeline({ repeat: -1, delay: 0.9 });
        sonarTl
          .fromTo(
            ringOne,
            { scale: 1, opacity: 0.45 },
            { scale: 1.55, opacity: 0, duration: 2.2, ease: "power2.out" },
            0
          )
          .fromTo(
            ringTwo,
            { scale: 1, opacity: 0.32 },
            { scale: 1.45, opacity: 0, duration: 2.2, ease: "power2.out" },
            0.75
          );
        sonarTlRef.current = sonarTl;
      }

      // 3. Micro-atenção periódica no ícone a cada ~7s
      const nudgeTl = gsap.timeline({
        repeat: -1,
        repeatDelay: 6.5,
        delay: 2.8,
      });
      nudgeTl
        .to(icon, {
          rotate: -12,
          scale: 1.1,
          duration: 0.14,
          ease: "power2.out",
        })
        .to(icon, {
          rotate: 10,
          scale: 1.12,
          duration: 0.14,
          ease: "power2.inOut",
        })
        .to(icon, {
          rotate: -6,
          scale: 1.05,
          duration: 0.12,
          ease: "power2.inOut",
        })
        .to(icon, {
          rotate: 0,
          scale: 1,
          duration: 0.18,
          ease: "power2.out",
        });
      nudgeTlRef.current = nudgeTl;

      // 4. Efeito magnético sutil para ponteiro fino (desktop)
      const supportsHover = window.matchMedia(
        "(hover: hover) and (pointer: fine)"
      ).matches;

      if (supportsHover) {
        quickXRef.current = gsap.quickTo(button, "x", {
          duration: 0.35,
          ease: "power3.out",
        });
        quickYRef.current = gsap.quickTo(button, "y", {
          duration: 0.35,
          ease: "power3.out",
        });
      }
    },
    { scope: containerRef }
  );

  const handlePointerEnter = () => {
    sonarTlRef.current?.pause();
    nudgeTlRef.current?.pause(0);
    if (ringOneRef.current && ringTwoRef.current) {
      gsap.set([ringOneRef.current, ringTwoRef.current], { opacity: 0 });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType !== "mouse" || !quickXRef.current || !quickYRef.current) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);
    const clampedX = Math.max(-6, Math.min(6, relX * 0.22));
    const clampedY = Math.max(-6, Math.min(6, relY * 0.22));
    quickXRef.current(clampedX);
    quickYRef.current(clampedY);
  };

  const handlePointerLeave = () => {
    quickXRef.current?.(0);
    quickYRef.current?.(0);
    sonarTlRef.current?.play();
    nudgeTlRef.current?.play();
  };

  const phoneNumber = "5585999411411"; // Formatted (85) 99941-1411
  const message = encodeURIComponent(
    "Olá! Gostaria de tirar dúvidas sobre a associação à ASSEC."
  );
  const whatsappUrl = `https://wa.me/${phoneNumber}?text=${message}`;

  const bottomPositionClass = cookieBannerOpen
    ? "bottom-52 md:bottom-[210px]"
    : pwaBannerOpen
    ? "bottom-44 md:bottom-44"
    : "bottom-6";

  return (
    <div
      ref={containerRef}
      className={`fixed right-6 z-40 transition-[bottom] duration-200 ease-out ${bottomPositionClass}`}
    >
      <a
        ref={buttonRef}
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Fale conosco no WhatsApp"
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onFocus={handlePointerEnter}
        onBlur={handlePointerLeave}
        className="relative flex items-center justify-center w-14 h-14 bg-[#25D366] text-white rounded-full shadow-[0_10px_25px_-5px_rgba(37,211,102,0.55)] hover:bg-[#20BA56] [@media(hover:hover)]:hover:shadow-[0_14px_30px_-5px_rgba(37,211,102,0.7)] active:scale-[0.94] transition-[background-color,box-shadow,transform] duration-150 ease-out-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/50 group"
      >
        {/* Anéis de pulso concêntrico (GPU transform + opacity) */}
        <span
          ref={ringOneRef}
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[#25D366] pointer-events-none opacity-0"
        />
        <span
          ref={ringTwoRef}
          aria-hidden="true"
          className="absolute inset-0 rounded-full border-2 border-[#25D366] pointer-events-none opacity-0"
        />

        {/* Tooltip contextual com indicador online */}
        <span
          role="status"
          className="absolute right-[calc(100%+14px)] flex items-center gap-2 bg-[#071A2D] text-white text-xs font-semibold px-3.5 py-2 rounded-full shadow-lg border border-white/15 whitespace-nowrap pointer-events-none opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-200 ease-out"
        >
          <span className="h-2 w-2 rounded-full bg-[#25D366] shrink-0" />
          <span>Fale Conosco</span>
        </span>

        {/* SVG Icon for WhatsApp */}
        <svg
          ref={iconRef}
          className="relative z-10 w-7 h-7 fill-current will-change-transform"
          viewBox="0 0 24 24"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.246 8.477 3.514 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.502-5.73-1.455L0 24zm6.59-4.846c1.66.986 3.298 1.448 5.355 1.449 5.483 0 9.944-4.461 9.947-9.948.002-2.657-1.026-5.155-2.896-7.028-1.87-1.872-4.363-2.902-7.027-2.903-5.485 0-9.947 4.461-9.95 9.948-.002 2.085.546 4.12 1.587 5.922l-.992 3.626 3.725-.976zm11.39-4.908c-.302-.15-1.787-.882-2.063-.982-.277-.1-.478-.15-.68.15-.201.3-.778.982-.953 1.183-.176.2-.352.226-.654.076-.301-.15-1.274-.47-2.426-1.498-.896-.8-1.501-1.787-1.678-2.088-.176-.302-.019-.465.132-.615.136-.135.302-.35.453-.526.15-.175.201-.3.301-.5.101-.2.05-.376-.025-.526-.075-.15-.68-1.637-.932-2.24-.246-.59-.497-.51-.68-.52-.176-.008-.377-.01-.578-.01-.201 0-.528.075-.804.376-.277.302-1.056 1.03-1.056 2.512 0 1.48 1.077 2.913 1.228 3.114.15.2 2.119 3.235 5.133 4.537.717.31 1.277.495 1.713.633.72.23 1.375.197 1.892.12.576-.087 1.787-.73 2.039-1.432.251-.703.251-1.304.176-1.432-.076-.127-.277-.201-.578-.352z" />
        </svg>
      </a>
    </div>
  );
}
