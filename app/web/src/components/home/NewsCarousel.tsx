"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { NewsImage } from "@/components/ui/NewsImage";
import { apiFetch } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { ChevronLeft, ChevronRight, Calendar, ArrowRight } from "lucide-react";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(Draggable, InertiaPlugin, ScrollToPlugin, useGSAP);

export interface Article {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  type: string;
  tags: string[];
  coverImage: string | null;
  active: boolean;
  createdAt: string;
}

const FALLBACK_NEWS: Article[] = [
  {
    id: "1",
    title: "Vitória Jurídica: ASSEC assegura direitos de servidor em processo administrativo",
    summary: "Através da atuação da assessoria jurídica especializada da associação, foi revertida a decisão desfavorável e garantida a justa defesa profissional.",
    content: "",
    type: "Jurídico",
    tags: ["Defesa", "PAD", "Jurídico"],
    coverImage: null,
    active: true,
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: "2",
    title: "Nova parceria com rede de clínicas médicas oferece até 50% de desconto",
    summary: "Nova parceria amplia o leque de atendimento médico e exames laboratoriais em Fortaleza e Região Metropolitana para todos os associados e dependentes.",
    content: "",
    type: "Parcerias",
    tags: ["Saúde", "Convênio", "Descontos"],
    coverImage: null,
    active: true,
    createdAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: "3",
    title: "Torneio Integração de Segurança Pública da ASSEC 2026",
    summary: "As inscrições estão abertas para o campeonato anual de futebol society. Venha integrar com as demais forças policiais do Ceará.",
    content: "",
    type: "Lazer",
    tags: ["Esporte", "Integração", "Lazer"],
    coverImage: null,
    active: true,
    createdAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString()
  },
  {
    id: "4",
    title: "ASSEC discute pauta salarial da segurança pública com deputados estaduais",
    summary: "Diretoria reuniu-se com a comissão parlamentar para apresentar as demandas urgentes de valorização da carreira e infraestrutura de trabalho.",
    content: "",
    type: "Institucional",
    tags: ["Pauta Salarial", "Assembleia", "Diretoria"],
    coverImage: null,
    active: true,
    createdAt: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString()
  }
];

interface NewsCarouselProps {
  initialArticles?: Article[];
}

export function NewsCarousel({ initialArticles }: NewsCarouselProps = {}) {
  const [articles, setArticles] = React.useState<Article[]>(() => {
    if (initialArticles && initialArticles.length > 0) {
      const active = initialArticles.filter((a) => a.active);
      return active.length > 0 ? active : FALLBACK_NEWS;
    }
    return [];
  });
  const [loading, setLoading] = React.useState(() => !initialArticles || initialArticles.length === 0);
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const sectionRef = React.useRef<HTMLElement>(null);
  const trackRef = React.useRef<HTMLDivElement>(null);
  const wasDraggedRef = React.useRef(false);

  React.useEffect(() => {
    if (initialArticles && initialArticles.length > 0) return;

    let isMounted = true;
    async function load() {
      try {
        const res = await apiFetch("/notices");
        if (res.ok && isMounted) {
          const data: Article[] = await res.json();
          const activeOnes = data.filter(a => a.active);
          setArticles(activeOnes.length > 0 ? activeOnes : FALLBACK_NEWS);
        } else if (isMounted) {
          setArticles(FALLBACK_NEWS);
        }
      } catch (err) {
        console.error("[NewsCarousel] Error fetching:", err);
        if (isMounted) setArticles(FALLBACK_NEWS);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    load();

    return () => {
      isMounted = false;
    };
  }, [initialArticles]);

  useGSAP(
    () => {
      const track = trackRef.current;
      if (!track || articles.length <= 1 || typeof window === "undefined") return;

      Draggable.create(track, {
        type: "scrollLeft",
        inertia: true,
        edgeResistance: 0.65,
        dragClickables: true,
        onDragStart: () => {
          wasDraggedRef.current = true;
        },
        onDragEnd: () => {
          window.setTimeout(() => {
            wasDraggedRef.current = false;
          }, 120);
        },
      });
    },
    { scope: sectionRef, dependencies: [articles.length] }
  );

  const getStepWidth = () => {
    const track = trackRef.current;
    const firstSlide = track?.querySelector("[data-news-slide]");
    if (!firstSlide) return 360;
    return firstSlide.getBoundingClientRect().width + 24;
  };

  const scrollToSlide = (index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const clamped = Math.max(0, Math.min(articles.length - 1, index));
    setCurrentIndex(clamped);
    const targetX = clamped * getStepWidth();
    gsap.to(track, {
      scrollTo: { x: targetX },
      duration: 0.45,
      ease: "power3.out",
      overwrite: "auto",
    });
  };

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track) return;
    const step = getStepWidth();
    if (step <= 0) return;
    const idx = Math.round(track.scrollLeft / step);
    setCurrentIndex(Math.min(Math.max(0, idx), articles.length - 1));
  };

  const nextSlide = () => {
    if (articles.length <= 1) return;
    const nextIdx = currentIndex + 1 >= articles.length ? 0 : currentIndex + 1;
    scrollToSlide(nextIdx);
  };

  const prevSlide = () => {
    if (articles.length <= 1) return;
    const prevIdx = currentIndex - 1 < 0 ? articles.length - 1 : currentIndex - 1;
    scrollToSlide(prevIdx);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-text-secondary gap-3 h-80">
        <div className="h-6 w-6 rounded-full border-2 border-accent border-t-transparent animate-spin" />
        <span className="text-sm font-medium">Carregando notícias...</span>
      </div>
    );
  }

  // Faixa arrastável unificada (3 visíveis no desktop, 1 no mobile) com Draggable + Inertia
  return (
    <section ref={sectionRef} className="py-16 sm:py-24 bg-bg-page border-b border-border font-sans overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
          <div>
            <span className="text-accent-dark uppercase tracking-widest text-xs font-bold block mb-2">Comunicação</span>
            <h2 className="font-serif font-bold text-3xl sm:text-4xl tracking-[-0.02em] text-primary">
              Notícias Recentes & Avisos
            </h2>
            <p className="text-text-secondary text-sm sm:text-base mt-2 max-w-2xl">
              Fique por dentro das últimas decisões jurídicas, parcerias conveniadas e ações de valorização das forças de segurança do Ceará.
            </p>
          </div>
          
          {/* Nav buttons */}
          {articles.length > 1 && (
            <div className="flex items-center gap-2 self-start md:self-end">
              <button 
                onClick={prevSlide}
                className="p-2.5 rounded-full border border-border bg-white text-primary hover:bg-slate-50 hover:text-accent-dark transition-[background-color,color,transform] duration-150 ease-out-strong active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-accent"
                aria-label="Notícia anterior"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button 
                onClick={nextSlide}
                className="p-2.5 rounded-full border border-border bg-white text-primary hover:bg-slate-50 hover:text-accent-dark transition-[background-color,color,transform] duration-150 ease-out-strong active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-accent"
                aria-label="Próxima notícia"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* Carousel Viewport (Draggable + Inertia) */}
        <div className="relative">
          <div
            ref={trackRef}
            onScroll={handleTrackScroll}
            onClickCapture={(e) => {
              if (wasDraggedRef.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            className="overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory cursor-grab active:cursor-grabbing"
            style={{ scrollbarWidth: "none" }}
          >
            <div className="flex flex-nowrap gap-6 w-full">
              {articles.map((article) => (
                <div
                  key={article.id}
                  data-news-slide
                  className="flex-shrink-0 w-[86vw] sm:w-[340px] md:w-[calc((100%-48px)/3)] snap-start"
                >
                  <ArticleCard article={article} />
                </div>
              ))}
            </div>
          </div>

          {/* Pagination dots for Mobile */}
          {articles.length > 1 && (
            <div className="flex justify-center gap-1.5 mt-8 md:hidden">
              {articles.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => scrollToSlide(idx)}
                  className={`h-2.5 rounded-full transition-[width,background-color] duration-200 ease-out-strong ${
                    currentIndex === idx ? "w-6 bg-accent-dark" : "w-2.5 bg-slate-300"
                  }`}
                  aria-label={`Ir para slide ${idx + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Call to action to see all news */}
        <div className="text-center mt-12">
          <Link
            href="/noticias"
            className="inline-flex items-center gap-2 text-accent-dark hover:text-primary font-bold transition-colors text-sm hover:underline"
          >
            <span>Ver todo o nosso informativo</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function ArticleCard({ article }: { article: Article }) {
  return (
    <Card className="flex flex-col h-full bg-white border border-border hover:shadow-md transition-[box-shadow,border-color,transform] duration-200 ease-out-strong rounded-xl overflow-hidden group p-0">
      {/* Thumbnail */}
      <div className="relative w-full aspect-video bg-slate-100 overflow-hidden shrink-0">
        {article.coverImage ? (
          <NewsImage
            src={article.coverImage}
            alt={article.title}
            fill
            variant="card"
            className="object-cover transition-transform duration-300 ease-out-strong [@media(hover:hover)]:group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#071A2D] to-[#0E2B47] flex flex-col items-center justify-center gap-2">
            <Image
              src="/logo-transparent.webp"
              alt="ASSEC Informativo"
              width={72}
              height={72}
              className="opacity-80 h-auto w-auto max-h-[72px] object-contain"
            />
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#D4AF37]">ASSEC Informativo</span>
          </div>
        )}
      </div>

      <div className="flex flex-col flex-1 p-5">
        {/* Date and Category Tag */}
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest mb-3">
          <span className="px-2 py-0.5 rounded-full bg-primary/5 text-primary">
            {article.type}
          </span>
          <span className="flex items-center gap-1 text-slate-400">
            <Calendar className="h-3 w-3" />
            {new Date(article.createdAt).toLocaleDateString("pt-BR")}
          </span>
        </div>

        {/* Title */}
        <h3 className="font-serif font-bold text-base text-primary mb-2 line-clamp-2 leading-snug group-hover:text-accent-dark transition-colors duration-200">
          {article.title}
        </h3>

        {/* Summary */}
        {article.summary && (
          <p className="text-text-secondary text-xs leading-relaxed mb-4 line-clamp-3">
            {article.summary}
          </p>
        )}

        {/* Tags */}
        {article.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-4 mt-auto">
            {article.tags.slice(0, 3).map((t) => (
              <span key={t} className="text-[9px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                #{t}
              </span>
            ))}
          </div>
        )}

        {/* Action Link */}
        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
          <Link
            href={`/noticias/${article.id}`}
            className="inline-flex items-center gap-1 text-accent-dark font-bold text-xs group-hover:text-primary transition-colors hover:underline"
          >
            <span>Ler matéria</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 duration-200" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
