"use client";

import * as React from "react";
import Link from "next/link";
import { Shield, Key, Heart, ShieldCheck, Landmark, MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { BenefitImage } from "@/components/ui/BenefitImage";
import { apiFetch } from "@/lib/api";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(Flip, useGSAP);

export interface BenefitItem {
  id: string;
  title: string;
  tag: string;
  description: string;
  details?: string | null;
  image?: string | null;
  icon?: string | null;
  location?: string | null;
  amenities?: string[];
  active: boolean;
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Shield,
  Heart,
  Key,
  ShieldCheck,
  Landmark,
};

const categories = ["Todos", "Jurídico", "Saúde", "Educação", "Lazer", "Assistência"];

interface BeneficiosClientProps {
  initialBenefits?: BenefitItem[];
}

export function BeneficiosClient({ initialBenefits = [] }: BeneficiosClientProps) {
  const searchParams = useSearchParams();
  const catParam = searchParams.get("cat");
  const [activeCategory, setActiveCategory] = React.useState("Todos");

  React.useEffect(() => {
    if (catParam) {
      const matchedCat = categories.find(
        (c) => c.toLowerCase() === catParam.toLowerCase()
      );
      if (matchedCat) {
        setActiveCategory(matchedCat);
      }
    }
  }, [catParam]);

  const [benefits, setBenefits] = React.useState<BenefitItem[]>(initialBenefits);
  const [loading, setLoading] = React.useState(initialBenefits.length === 0);
  const gridRef = React.useRef<HTMLDivElement>(null);
  const flipStateRef = React.useRef<Flip.FlipState | null>(null);

  React.useEffect(() => {
    if (initialBenefits.length > 0) return;

    let isMounted = true;
    const fetchBenefits = async () => {
      try {
        const res = await apiFetch("/benefits");
        if (res.ok && isMounted) {
          const data = await res.json();
          setBenefits(data);
        }
      } catch (err) {
        console.error("Failed to fetch benefits:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchBenefits();
    return () => {
      isMounted = false;
    };
  }, [initialBenefits]);

  const filteredBenefits = activeCategory === "Todos"
    ? benefits
    : benefits.filter((b) => b.tag.toLowerCase() === activeCategory.toLowerCase());

  const handleSelectCategory = (category: string) => {
    if (category === activeCategory) return;
    if (
      gridRef.current &&
      typeof window !== "undefined" &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const cards = gridRef.current.querySelectorAll("[data-benefit-card]");
      if (cards.length > 0) {
        flipStateRef.current = Flip.getState(cards);
      }
    }
    setActiveCategory(category);
  };

  useGSAP(
    () => {
      if (!flipStateRef.current || !gridRef.current) return;
      const state = flipStateRef.current;
      flipStateRef.current = null;
      const targets = gridRef.current.querySelectorAll("[data-benefit-card]");

      Flip.from(state, {
        targets,
        duration: 0.4,
        ease: "power2.out",
        absoluteOnLeave: true,
        scale: false,
        stagger: 0.025,
        onEnter: (elements) =>
          gsap.fromTo(
            elements,
            { opacity: 0, y: 10 },
            {
              opacity: 1,
              y: 0,
              duration: 0.3,
              ease: "power2.out",
              overwrite: true,
              clearProps: "transform,opacity",
            }
          ),
        onLeave: (elements) =>
          gsap.to(elements, {
            opacity: 0,
            scale: 0.96,
            duration: 0.2,
            ease: "power2.in",
            overwrite: true,
          }),
        onComplete: () => {
          gsap.set(targets, { clearProps: "transform,opacity" });
        },
      });
    },
    { dependencies: [activeCategory, filteredBenefits.length], scope: gridRef }
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-none">
      <div className="text-center mb-12">
        <span className="text-accent-dark uppercase tracking-widest text-xs font-bold font-sans">Vantagens</span>
        <h1 className="font-serif font-bold text-4xl text-primary mt-2">
          Benefícios para Você e Sua Família
        </h1>
        <p className="text-text-secondary max-w-2xl mx-auto mt-4 text-sm sm:text-base">
          Ser parceiro da ASSEC é contar com uma rede de proteção e vantagens projetadas para dar mais tranquilidade e qualidade de vida no seu dia a dia.
        </p>
      </div>

      {/* Starting Phase Hero Banner */}
      <div className="bg-gradient-to-r from-primary via-primary-light to-secondary p-6 sm:p-8 rounded-2xl text-white shadow-lg mb-12 relative overflow-hidden border border-primary-light">
        <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none animate-none">
          <Shield className="h-64 w-64 text-white" />
        </div>
        <div className="relative z-10 max-w-2xl">
          <span className="bg-accent text-primary px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider inline-block mb-4 shadow-sm">
            Novos Convênios
          </span>
          <h2 className="text-2xl sm:text-3xl font-serif font-bold mb-3 leading-snug">
            Planos de Saúde, Odontologia e Lazer com Condições Diferenciadas
          </h2>
          <p className="text-gray-200 text-sm sm:text-base mb-6 leading-relaxed">
            Estamos constantemente expandindo a nossa rede de parcerias para garantir que você e seus dependentes tenham acesso a serviços de excelência pagando menos.
          </p>
          <div className="flex flex-wrap gap-4">
            <a
              href="/associe-se"
              className="bg-accent text-primary px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-accent-light transition-all shadow-md inline-flex items-center gap-2"
            >
              <span>Seja um Associado</span>
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </a>
            <a
              href="https://wa.me/5585999999999?text=Ol%C3%A1,%20gostaria%20de%20indicar%20uma%20parceria%20para%20a%20ASSEC"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-6 py-2.5 rounded-lg text-sm font-semibold transition-all backdrop-blur-sm inline-flex items-center gap-2"
            >
              <span>Indicar Parceria</span>
            </a>
          </div>
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap justify-center gap-2 mb-12">
        {categories.map((category) => {
          const isActive = activeCategory === category;
          return (
            <button
              key={category}
              onClick={() => handleSelectCategory(category)}
              className={`relative px-5 py-2 rounded-full text-sm font-semibold transition-colors duration-150 active:scale-[0.97] ${
                isActive
                  ? "text-white"
                  : "bg-bg-surface text-text-secondary hover:bg-gray-100 border border-border"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="benefit-tab-pill"
                  className="absolute inset-0 rounded-full bg-primary shadow-md -z-0"
                  transition={{ type: "spring", duration: 0.35, bounce: 0 }}
                />
              )}
              <span className="relative z-10">{category}</span>
            </button>
          );
        })}
      </div>

      {/* Grid of Benefits */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        </div>
      ) : (
        <>
          <div ref={gridRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 relative">
            {benefits.map((benefit) => {
              const Icon = iconMap[benefit.icon || ""] || Shield;
              const hasImage = !!benefit.image;
              const matches =
                activeCategory === "Todos" ||
                benefit.tag.toLowerCase() === activeCategory.toLowerCase();
              const resolvedSrc = benefit.image
                ? benefit.image.startsWith("data:")
                  ? `/beneficio-imagem/${benefit.id}`
                  : benefit.image
                : null;
              return (
                <div
                  key={benefit.id}
                  data-benefit-card
                  data-flip-id={benefit.id}
                  className={matches ? "h-full" : "hidden"}
                >
                  <Card className="flex flex-col justify-between h-full relative overflow-hidden group transition-[box-shadow,border-color,transform] duration-200 ease-out-strong [@media(hover:hover)]:hover:-translate-y-1 hover:shadow-lg p-0 border-l-4 border-l-accent-dark">
                    <div className="flex flex-col h-full justify-between">
                      <div>
                        {resolvedSrc && (
                          <Link
                            href={`/beneficios/${benefit.id}`}
                            className="block w-full overflow-hidden rounded-t-lg border-b border-border/60"
                            aria-label={`Ver detalhes de ${benefit.title}`}
                          >
                            <BenefitImage
                              src={resolvedSrc}
                              alt={benefit.title}
                              variant="card"
                              imageClassName="[@media(hover:hover)]:group-hover:scale-105 transition-transform duration-300 ease-out-strong"
                            />
                          </Link>
                        )}
                        
                        {benefit.tag && (
                          <span className={`absolute top-4 right-4 z-20 text-[10px] uppercase font-bold tracking-wider px-2.5 py-1 rounded shadow-md border ${
                            hasImage
                              ? "bg-primary text-white border-white/10"
                              : "bg-accent/90 text-primary border-transparent"
                          }`}>
                            {benefit.tag}
                          </span>
                        )}
                        
                        <div className="p-6">
                          {!hasImage && (
                            <div className="p-3 bg-primary text-accent rounded-lg w-fit mb-4">
                              <Icon className="h-6 w-6" />
                            </div>
                          )}
                          
                          <Link
                            href={`/beneficios/${benefit.id}`}
                            className="block group/title focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded"
                          >
                            <h3 className="font-serif font-bold text-lg text-primary mb-2 group-hover/title:text-accent-dark transition-colors">
                              {benefit.title}
                            </h3>
                          </Link>
                          <p className="text-text-secondary text-sm leading-relaxed line-clamp-3">
                            {benefit.description}
                          </p>
                          
                          {benefit.location && (
                            <p className="text-xs text-text-muted mt-2.5 font-semibold inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-accent-dark shrink-0" />
                              <span>{benefit.location}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-6 pb-6">
                        <div className="pt-4 flex justify-between items-center border-t border-border">
                          <span className="text-xs text-text-muted font-sans font-medium">
                            Categoria: {benefit.tag}
                          </span>
                          <Link
                            href={`/beneficios/${benefit.id}`}
                            className="text-xs font-bold text-primary hover:text-accent-dark transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded px-1"
                          >
                            <span>Saber mais</span>
                            <svg className="h-3 w-3 transition-transform group-hover:translate-x-0.5 duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" />
                            </svg>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                </div>
              );
            })}
          </div>

          {filteredBenefits.length === 0 && (
            benefits.length === 0 ? (
              <Card className="max-w-2xl mx-auto p-8 text-center bg-white border border-gray-100 shadow-sm rounded-xl transition-opacity duration-200 animate-fade-in">
                <div className="p-4 bg-accent/10 text-accent-dark rounded-full w-fit mx-auto mb-4 animate-none">
                  <Landmark className="h-8 w-8 text-primary" />
                </div>
                <h3 className="font-serif font-bold text-xl text-primary mb-2">
                  Preparando Grandes Novidades para Você!
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed max-w-lg mx-auto">
                  Nossa equipe de parcerias está em negociações avançadas com os melhores planos de saúde, odontologia, instituições de ensino e colônias de férias do estado. Muito em breve, você terá acesso a descontos e coberturas exclusivas aqui no portal. Fique atento!
                </p>
              </Card>
            ) : (
              <div className="text-center py-12 text-text-secondary transition-opacity duration-200 animate-fade-in">
                Nenhum benefício encontrado para esta categoria.
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
