import * as React from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

export type BenefitImageVariant = "card" | "hero" | "thumbnail";
export type BenefitImageFit = "adaptive" | "cover" | "contain";

const variantAspect: Record<BenefitImageVariant, string> = {
  card: "aspect-[16/10]",
  hero: "aspect-[4/3] sm:aspect-[16/9]",
  thumbnail: "aspect-[4/3]",
};

const variantSizes: Record<BenefitImageVariant, string> = {
  card: "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw",
  hero: "(max-width: 1024px) 100vw, 896px",
  thumbnail: "(max-width: 768px) 40vw, 240px",
};

const variantPadding: Record<BenefitImageVariant, string> = {
  card: "p-2.5 sm:p-3",
  hero: "p-3 sm:p-5",
  thumbnail: "p-1.5",
};

interface BenefitImageProps {
  src: string;
  alt: string;
  variant?: BenefitImageVariant;
  fit?: BenefitImageFit;
  priority?: boolean;
  className?: string;
  imageClassName?: string;
}

/**
 * Componente responsivo e adaptativo para imagens de benefícios/convênios.
 * Por padrão (`fit="adaptive"`), utiliza fundo ambiente suave + `object-contain`
 * para evitar cortes em logotipos, artes verticais e banners em qualquer largura de tela.
 */
export function BenefitImage({
  src,
  alt,
  variant = "card",
  fit = "adaptive",
  priority = false,
  className,
  imageClassName,
}: BenefitImageProps) {
  const isInlineOrExternal =
    src.startsWith("/uploads/") ||
    src.startsWith("data:") ||
    src.startsWith("blob:") ||
    (src.startsWith("http") && !src.includes("assecce.com.br"));

  const isCover = fit === "cover";

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-slate-100 select-none",
        variantAspect[variant],
        className
      )}
    >
      {/* Camada ambiente desfocada para preencher qualquer proporção sem cortes ou barras secas */}
      {!isCover && (
        <Image
          src={src}
          alt=""
          aria-hidden="true"
          fill
          sizes={variantSizes[variant]}
          unoptimized={isInlineOrExternal}
          loading={priority ? "eager" : "lazy"}
          className="object-cover scale-125 blur-2xl opacity-35 saturate-125 pointer-events-none"
        />
      )}

      {/* Gradiente sutil de contraste para dar acabamento editorial */}
      {!isCover && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-slate-900/10 pointer-events-none"
        />
      )}

      {/* Imagem principal preservando integralmente o enquadramento */}
      <div
        className={cn(
          "relative z-10 w-full h-full",
          isCover ? "" : variantPadding[variant]
        )}
      >
        <div className="relative w-full h-full">
          <Image
            src={src}
            alt={alt}
            fill
            sizes={variantSizes[variant]}
            quality={85}
            priority={priority}
            loading={priority ? "eager" : "lazy"}
            unoptimized={isInlineOrExternal}
            className={cn(
              isCover
                ? "object-cover object-center"
                : "object-contain drop-shadow-sm",
              imageClassName
            )}
          />
        </div>
      </div>
    </div>
  );
}
