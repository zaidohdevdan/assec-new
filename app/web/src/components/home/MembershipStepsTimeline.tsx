"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STEPS = [
  {
    number: "1",
    title: "Envie seu Pré-Cadastro Online",
    description:
      "Preencha seus dados básicos e órgão de lotação no formulário ao lado em menos de 1 minuto.",
  },
  {
    number: "2",
    title: "Validação Rápida pelo WhatsApp",
    description:
      "Nossa equipe de atendimento entra em contato para confirmar sua documentação funcional e tirar dúvidas.",
  },
  {
    number: "3",
    title: "Proteção e Carteira Digital Ativas",
    description:
      "Você recebe acesso ao Portal do Associado, Carteira Funcional com QR Code, Plantão Jurídico 24h e rede de descontos.",
  },
];

export function MembershipStepsTimeline() {
  const containerRef = React.useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const container = containerRef.current;
      if (!container || typeof window === "undefined") return;

      const segments = container.querySelectorAll("[data-step-segment]");
      const badges = container.querySelectorAll("[data-step-badge]");
      const items = container.querySelectorAll("[data-step-item]");

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.set(segments, { scaleY: 1 });
        gsap.set(badges, { boxShadow: "0 0 0 4px rgba(184, 150, 12, 0.25)" });
        return;
      }

      if (items.length > 0) {
        gsap.fromTo(
          items,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.45,
            stagger: 0.1,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: container,
              start: "top 82%",
              once: true,
            },
          }
        );
      }

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: container,
          start: "top 80%",
          end: "bottom 55%",
          scrub: 0.4,
        },
      });

      if (badges[0]) {
        tl.to(badges[0], {
          boxShadow: "0 0 0 4px rgba(184, 150, 12, 0.28)",
          duration: 0.15,
          ease: "power2.out",
        });
      }

      if (segments[0]) {
        tl.fromTo(
          segments[0],
          { scaleY: 0 },
          { scaleY: 1, duration: 0.4, ease: "none" }
        );
      }

      if (badges[1]) {
        tl.to(badges[1], {
          boxShadow: "0 0 0 4px rgba(184, 150, 12, 0.28)",
          duration: 0.15,
          ease: "power2.out",
        });
      }

      if (segments[1]) {
        tl.fromTo(
          segments[1],
          { scaleY: 0 },
          { scaleY: 1, duration: 0.4, ease: "none" }
        );
      }

      if (badges[2]) {
        tl.to(badges[2], {
          boxShadow: "0 0 0 4px rgba(184, 150, 12, 0.28)",
          duration: 0.15,
          ease: "power2.out",
        });
      }
    },
    { scope: containerRef }
  );

  return (
    <div ref={containerRef} className="flex flex-col">
      {STEPS.map((step, idx) => {
        const isLast = idx === STEPS.length - 1;
        return (
          <div key={step.number} data-step-item className="flex items-stretch gap-4">
            {/* Coluna esquerda: círculo numerado + segmento apenas entre 1->2 e 2->3 */}
            <div className="flex flex-col items-center shrink-0">
              <div
                data-step-badge
                className="h-9 w-9 rounded-full bg-primary text-accent font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs transition-colors"
              >
                {step.number}
              </div>
              {!isLast && (
                <div
                  aria-hidden="true"
                  className="w-[2px] flex-1 bg-border rounded-full overflow-hidden my-1.5 min-h-[24px]"
                >
                  <div
                    data-step-segment
                    className="w-full h-full bg-accent-dark origin-top scale-y-0"
                  />
                </div>
              )}
            </div>

            {/* Conteúdo do passo */}
            <div className={isLast ? "pb-0" : "pb-5"}>
              <h3 className="font-sans font-bold text-base text-primary leading-snug pt-1">
                {step.title}
              </h3>
              <p className="text-xs sm:text-sm text-text-secondary mt-1 leading-relaxed">
                {step.description}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
