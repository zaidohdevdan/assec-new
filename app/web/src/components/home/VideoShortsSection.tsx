"use client";

import * as React from "react";
import { Play, Youtube, ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Card } from "@/components/ui/card";
import { motion, AnimatePresence } from "framer-motion";
import { createPortal } from "react-dom";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { useGSAP } from "@gsap/react";
import { useSwipeToDismiss } from "@/hooks/useSwipeToDismiss";

gsap.registerPlugin(Draggable, InertiaPlugin, ScrollToPlugin, useGSAP);

import Image from "next/image";

interface VideoItem {
  id: string;
  title: string;
  youtubeUrl: string;
  active: boolean;
}

function getYouTubeId(url: string): string | null {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? match[2] : null;
}

function isYouTubeShort(url: string): boolean {
  return /\/shorts\//i.test(url);
}

export function VideoShortsSection() {
  const [videos, setVideos] = React.useState<VideoItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalVideo, setModalVideo] = React.useState<VideoItem | null>(null);
  const [mounted, setMounted] = React.useState(false);
  const [activeScrollIndex, setActiveScrollIndex] = React.useState(0);

  React.useEffect(() => {
    setMounted(true);
  }, []);
  
  // Ref for section scope, horizontal scroll container and drag suppression
  const sectionRef = React.useRef<HTMLElement>(null);
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const wasDraggedRef = React.useRef(false);

  const handleCloseModal = React.useCallback(() => {
    setModalVideo(null);
  }, []);

  const { sheetRef, backdropRef, handlers: swipeHandlers } = useSwipeToDismiss({
    onClose: handleCloseModal,
    enabled: !!modalVideo,
  });

  useGSAP(
    () => {
      const container = scrollContainerRef.current;
      if (!container || videos.length <= 1 || typeof window === "undefined") return;

      // Apenas ativa GSAP Draggable em dispositivos com ponteiro fino (mouse desktop).
      // No mobile/PWA, o scroll nativo + snap-x entrega arraste fluido sem conflito.
      const isFinePointer = window.matchMedia(
        "(hover: hover) and (pointer: fine)"
      ).matches;
      if (!isFinePointer) return;

      Draggable.create(container, {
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
    { scope: sectionRef, dependencies: [videos.length] }
  );

  React.useEffect(() => {
    async function loadVideos() {
      try {
        const res = await apiFetch("/videos");
        if (res.ok) {
          const data: VideoItem[] = await res.json();
          setVideos(data.filter((v) => v.active));
        }
      } catch (err) {
        console.error("Erro ao carregar vídeos:", err);
      } finally {
        setLoading(false);
      }
    }
    loadVideos();
  }, []);

  // Lock body scroll and listen for Escape when modal is active
  React.useEffect(() => {
    if (!modalVideo) {
      document.body.style.overflow = "";
      return;
    }

    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModalVideo(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [modalVideo]);

  const handleScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, clientWidth } = scrollContainerRef.current;
      const isMobile = clientWidth <= 640;
      const cardWidth = isMobile ? Math.min(clientWidth * 0.76, 290) : 280;
      const gap = isMobile ? 16 : 24;
      const index = Math.round(scrollLeft / (cardWidth + gap));
      setActiveScrollIndex(Math.min(Math.max(0, index), videos.length - 1));
    }
  };

  const scroll = (direction: "left" | "right") => {
    if (scrollContainerRef.current) {
      const { scrollLeft, clientWidth } = scrollContainerRef.current;
      const isMobile = clientWidth <= 640;
      const cardWidth = isMobile ? Math.min(clientWidth * 0.76, 290) : 280;
      const gap = isMobile ? 16 : 24;
      const step = cardWidth + gap;
      const scrollTo = direction === "left"
        ? Math.max(0, scrollLeft - step)
        : scrollLeft + step;

      gsap.to(scrollContainerRef.current, {
        scrollTo: { x: scrollTo },
        duration: 0.45,
        ease: "power3.out",
        overwrite: "auto",
      });
    }
  };

  const scrollToCard = (index: number) => {
    if (scrollContainerRef.current) {
      const clientWidth = scrollContainerRef.current.clientWidth;
      const isMobile = clientWidth <= 640;
      const cardWidth = isMobile ? Math.min(clientWidth * 0.76, 290) : 280;
      const gap = isMobile ? 16 : 24;
      gsap.to(scrollContainerRef.current, {
        scrollTo: { x: index * (cardWidth + gap) },
        duration: 0.45,
        ease: "power3.out",
        overwrite: "auto",
      });
    }
  };

  if (loading) {
    return (
      <section className="py-16 bg-white border-b border-border">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-accent-dark mx-auto" />
        </div>
      </section>
    );
  }

  if (videos.length === 0) {
    return null; // Oculta a seção inteira se não houver vídeos
  }

  return (
    <section ref={sectionRef} className="py-16 sm:py-24 bg-[#F8FAFC] border-b border-border overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-8 gap-4">
          <div>
            <span className="text-accent-dark uppercase tracking-widest text-xs font-bold font-sans flex items-center gap-1.5">
              <Youtube className="h-4 w-4 text-red-600 fill-red-600" />
              ASSEC em Foco
            </span>
            <h2 className="font-serif font-bold text-3xl sm:text-4xl text-primary mt-2 mb-2">
              Vídeos e Shorts Recentes
            </h2>
            <p className="text-text-secondary max-w-2xl text-xs sm:text-sm">
              Acompanhe as nossas ações, esclarecimentos jurídicos e novidades diretamente em formato de vídeo rápido.
            </p>
          </div>
          
          {/* Navigation Arrows — apenas desktop (no mobile usa swipe) */}
          {videos.length > 1 && (
            <div className="hidden sm:flex gap-2 shrink-0 self-end sm:self-auto">
              <button 
                onClick={() => scroll("left")}
                className="h-10 w-10 rounded-full border border-border flex items-center justify-center text-text-primary hover:bg-slate-50 transition-colors shadow-sm focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Rolar vídeos para esquerda"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button 
                onClick={() => scroll("right")}
                className="h-10 w-10 rounded-full border border-border flex items-center justify-center text-text-primary hover:bg-slate-50 transition-colors shadow-sm focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Rolar vídeos para direita"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>

        {/* Outer container with indicator overlays */}
        <div className="relative">
          {/* Left edge shadow indicator */}
          <div className="absolute left-0 top-0 bottom-6 w-8 bg-gradient-to-r from-[#F8FAFC] to-transparent z-20 pointer-events-none md:hidden" />
          
          {/* Right edge shadow indicator */}
          <div className="absolute right-0 top-0 bottom-6 w-8 bg-gradient-to-l from-[#F8FAFC] to-transparent z-20 pointer-events-none md:hidden" />

          {/* Videos Shelf (Native snap scroll on mobile/PWA, Draggable on desktop) */}
          <div 
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="overflow-x-auto pb-6 scrollbar-hide snap-x snap-mandatory lg:snap-none -mx-4 px-[12vw] sm:mx-0 sm:px-0 scroll-px-[12vw] sm:scroll-px-0 touch-pan-x lg:cursor-grab lg:active:cursor-grabbing"
            style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}
          >
            <div className="inline-flex flex-nowrap gap-4 sm:gap-6">
              {videos.map((video) => {
                const youtubeId = getYouTubeId(video.youtubeUrl);
                if (!youtubeId) return null;
                const isShort = isYouTubeShort(video.youtubeUrl);

                return (
                  <div 
                    key={video.id} 
                    className="flex-shrink-0 w-[76vw] max-w-[290px] sm:w-[280px] sm:max-w-none snap-center snap-always sm:snap-start"
                  >
                    <Card className="overflow-hidden border border-border bg-slate-50 shadow-sm transition-[box-shadow,border-color,transform] duration-200 ease-out-strong hover:shadow-md hover:border-accent flex flex-col h-full rounded-2xl p-0">
                      {/* Aspect Ratio 9:16 for vertical Shorts */}
                      <div className="relative w-full aspect-[9/16] bg-black group overflow-hidden">
                      {/* High quality thumbnail from youtube */}
                        <Image
                          src={`https://img.youtube.com/vi/${youtubeId}/maxresdefault.jpg`}
                          alt={video.title}
                          fill
                          sizes="(max-width: 640px) 76vw, 280px"
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 ease-out-strong [@media(hover:hover)]:group-hover:scale-105"
                          onError={(e) => {
                            // Fallback to hqdefault if maxresdefault is not available
                            const target = e.currentTarget as HTMLImageElement;
                            if (!target.src.includes('hqdefault')) {
                              target.src = `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
                            }
                          }}
                        />
                        {/* Dark Overlay gradient */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/20 opacity-95 transition-opacity group-hover:opacity-100" />
                        
                        {/* YouTube Brand Badge - top right */}
                        <div className="absolute top-3 right-3 flex items-center gap-1 bg-black/70 backdrop-blur-sm px-2 py-1 rounded-full border border-white/10">
                          <Youtube className="h-3 w-3 text-red-500 fill-red-500" />
                          <span className="text-[9px] font-bold text-white uppercase tracking-wider">
                            {isShort ? "Shorts" : "Vídeo"}
                          </span>
                        </div>
                        
                        {/* Play Button Overlay */}
                        <button
                          onClick={() => {
                            if (wasDraggedRef.current) return;
                            setModalVideo(video);
                          }}
                          className="absolute inset-0 flex flex-col items-center justify-center text-white focus:outline-none"
                          aria-label={`Reproduzir vídeo: ${video.title}`}
                        >
                          <div className="h-12 w-12 sm:h-16 sm:w-16 rounded-full bg-accent text-primary flex items-center justify-center shadow-2xl transition-transform duration-200 ease-out-strong [@media(hover:hover)]:group-hover:scale-110">
                            <Play className="h-5 w-5 sm:h-6 sm:w-6 fill-primary ml-1" />
                          </div>
                        </button>

                        {/* Title text overlay */}
                        <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 text-left bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none">
                          <span className="text-[10px] text-accent font-bold uppercase tracking-widest block mb-1">
                            {isShort ? "Shorts" : "Vídeo ASSEC"}
                          </span>
                          <h3 className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-3 font-sans">
                            {video.title}
                          </h3>
                        </div>
                      </div>
                    </Card>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mobile Pagination Dots */}
        {videos.length > 1 && (
          <div className="flex justify-center gap-1.5 mt-2 md:hidden">
            {videos.map((_, idx) => (
              <button
                key={idx}
                onClick={() => scrollToCard(idx)}
                className={`h-2 rounded-full transition-[width,background-color] duration-200 ease-out-strong ${
                  activeScrollIndex === idx ? "w-5 bg-accent-dark" : "w-2 bg-slate-300"
                }`}
                aria-label={`Ir para vídeo ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Lightbox Video Modal (YouTube standard 16:9 on desktop, 9:16 for Shorts) */}
      {mounted && typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {modalVideo && (() => {
            const modalIsShort = isYouTubeShort(modalVideo.youtubeUrl);
            const modalYoutubeId = getYouTubeId(modalVideo.youtubeUrl);
            return (
              <motion.div
                ref={backdropRef}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[9999] flex items-center justify-center p-3 sm:p-6"
                onClick={() => setModalVideo(null)}
                role="dialog"
                aria-modal="true"
                aria-label={modalVideo.title}
              >
                <motion.div
                  ref={sheetRef}
                  initial={{ scale: 0.96, y: 12 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.96, y: 12 }}
                  transition={{ type: "spring", duration: 0.28, bounce: 0 }}
                  className={`relative bg-[#0B1220] rounded-2xl overflow-hidden border border-white/15 shadow-2xl flex flex-col max-h-[90dvh] ${
                    modalIsShort
                      ? "w-[min(92vw,460px,calc((88dvh-80px)*0.5625))]"
                      : "w-[min(95vw,1040px)]"
                  }`}
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Top Bar (with mobile swipe-to-dismiss handle & close button outside player controls) */}
                  <div
                    {...swipeHandlers}
                    className="flex flex-col bg-[#071A2D] border-b border-white/10 shrink-0 select-none"
                  >
                    <div className="sm:hidden flex justify-center pt-2 pb-0.5">
                      <div className="w-10 h-1 rounded-full bg-white/30" />
                    </div>
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1.5 text-[10px] text-[#D4AF37] font-bold uppercase tracking-widest">
                          <Youtube className="h-3.5 w-3.5 text-red-500 fill-red-500 shrink-0" />
                          <span>{modalIsShort ? "YouTube Shorts" : "Vídeo ASSEC"}</span>
                        </span>
                        <h3 className="text-xs sm:text-sm font-bold text-white leading-snug line-clamp-1 text-left mt-0.5">
                          {modalVideo.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModalVideo(null)}
                        className="min-h-[40px] min-w-[40px] h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors shrink-0 border border-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                        aria-label="Fechar vídeo"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  {/* Native YouTube IFrame Player with full controls */}
                  <div
                    className={`relative w-full bg-black ${
                      modalIsShort ? "aspect-[9/16]" : "aspect-video"
                    }`}
                  >
                    <iframe
                      src={`https://www.youtube.com/embed/${modalYoutubeId}?autoplay=1&rel=0`}
                      title={modalVideo.title}
                      className="absolute inset-0 w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>,
        document.body
      )}
    </section>
  );
}
