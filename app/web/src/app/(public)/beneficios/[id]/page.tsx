import * as React from "react";
import Link from "next/link";
import { Metadata } from "next";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Heart,
  Key,
  Landmark,
  MapPin,
  MessageCircle,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { BenefitImage } from "@/components/ui/BenefitImage";
import { ReadingProgressBar } from "@/components/ui/ReadingProgressBar";
import { ShareButton } from "@/components/ui/ShareButton";
import { SplitHeading } from "@/components/ui/SplitHeading";
import { Card } from "@/components/ui/card";
import { sanitizeHtml } from "@/lib/sanitize";
import { getServerApiBase } from "@/lib/api";

// ─── Types ────────────────────────────────────────────────────────────────────

interface BenefitDetail {
  id: string;
  title: string;
  tag: string;
  description: string;
  details: string | null;
  image: string | null;
  icon: string | null;
  location: string | null;
  amenities: string[];
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// ─── Styles & Icons ───────────────────────────────────────────────────────────

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Shield,
  Heart,
  Key,
  ShieldCheck,
  Landmark,
};

const categoryStyles: Record<string, { text: string; dot: string }> = {
  jurídico: { text: "text-blue-700 bg-blue-50 border-blue-200", dot: "bg-blue-500" },
  saúde: { text: "text-emerald-700 bg-emerald-50 border-emerald-200", dot: "bg-emerald-500" },
  educação: { text: "text-purple-700 bg-purple-50 border-purple-200", dot: "bg-purple-500" },
  lazer: { text: "text-amber-700 bg-amber-50 border-amber-200", dot: "bg-amber-500" },
  assistência: { text: "text-slate-700 bg-slate-100 border-slate-200", dot: "bg-slate-500" },
};

function getCategoryBadgeStyle(tag: string) {
  return (
    categoryStyles[tag.toLowerCase()] ?? {
      text: "text-slate-700 bg-slate-100 border-slate-200",
      dot: "bg-slate-400",
    }
  );
}

// ─── Data Fetching ────────────────────────────────────────────────────────────

async function getBenefit(id: string): Promise<BenefitDetail | null> {
  try {
    const url = `${getServerApiBase()}/benefits/${id}`;
    const res = await fetch(url, { next: { revalidate: 60 } });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.error(`[getBenefit] Fetch failed for id=${id}:`, err);
  }
  return null;
}

async function getRelatedBenefits(currentId: string, currentTag: string): Promise<BenefitDetail[]> {
  try {
    const res = await fetch(`${getServerApiBase()}/benefits`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const data: BenefitDetail[] = await res.json();
    if (!Array.isArray(data)) return [];

    const candidates = data.filter((b) => b.active && b.id !== currentId);
    const sameCategory = candidates.filter(
      (b) => b.tag.toLowerCase() === currentTag.toLowerCase()
    );
    const others = candidates.filter(
      (b) => b.tag.toLowerCase() !== currentTag.toLowerCase()
    );
    return [...sameCategory, ...others].slice(0, 3);
  } catch {
    return [];
  }
}

// ─── Metadata ─────────────────────────────────────────────────────────────────

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const benefit = await getBenefit(id);

  if (!benefit || !benefit.active) {
    return {
      title: "Benefício não encontrado",
      description: "Confira a rede de benefícios e convênios da ASSEC Ceará.",
    };
  }

  const canonicalUrl = `https://assecce.com.br/beneficios/${id}`;
  const ogImage = benefit.image
    ? `https://assecce.com.br/beneficio-imagem/${id}`
    : "https://assecce.com.br/escudo-logo.webp";

  return {
    title: `${benefit.title} | Benefícios ASSEC`,
    description:
      benefit.description ||
      "Conheça os benefícios e convênios exclusivos da ASSEC Ceará.",
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "article",
      url: canonicalUrl,
      title: benefit.title,
      description:
        benefit.description ||
        "Conheça os benefícios e convênios exclusivos da ASSEC Ceará.",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: benefit.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: benefit.title,
      description:
        benefit.description ||
        "Conheça os benefícios e convênios exclusivos da ASSEC Ceará.",
      images: [ogImage],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large" as const,
        "max-snippet": -1,
      },
    },
  };
}

// ─── Page Component ───────────────────────────────────────────────────────────

export default async function BeneficioDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const benefit = await getBenefit(id);

  if (!benefit || !benefit.active) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center font-sans">
        <div className="bg-slate-50 border border-dashed border-slate-200 rounded-lg max-w-xl mx-auto p-12 flex flex-col items-center gap-4">
          <ShieldAlert className="h-10 w-10 text-red-500" />
          <h2 className="font-serif font-bold text-xl text-primary">
            Benefício não encontrado
          </h2>
          <p className="text-text-secondary text-sm max-w-sm">
            O convênio ou benefício que você está procurando não existe ou não está mais ativo.
          </p>
          <Link
            href="/beneficios"
            className="inline-flex items-center gap-2 bg-primary text-white hover:bg-primary-light font-bold text-xs uppercase tracking-widest px-5 py-2.5 rounded shadow transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para benefícios
          </Link>
        </div>
      </div>
    );
  }

  const relatedBenefits = await getRelatedBenefits(benefit.id, benefit.tag);
  const Icon = iconMap[benefit.icon || ""] || Shield;
  const catStyle = getCategoryBadgeStyle(benefit.tag);
  const canonicalUrl = `https://assecce.com.br/beneficios/${id}`;
  const ogImage = benefit.image
    ? `https://assecce.com.br/beneficio-imagem/${id}`
    : "https://assecce.com.br/escudo-logo.webp";

  const resolvedImageSrc = benefit.image
    ? benefit.image.startsWith("data:")
      ? `/beneficio-imagem/${benefit.id}`
      : benefit.image
    : null;

  const detailsText = benefit.details?.trim() || "";
  const isHtmlDetails = detailsText.length > 0 && /<[a-z][\s\S]*>/i.test(detailsText);

  const whatsappMessage = encodeURIComponent(
    `Olá! Gostaria de saber mais sobre o benefício: ${benefit.title}`
  );
  const whatsappUrl = `https://wa.me/5585999411411?text=${whatsappMessage}`;

  // ── JSON-LD: Service + BreadcrumbList ───────────────────────────────────────
  const serviceJsonLd = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: benefit.title,
    description: benefit.description,
    serviceType: benefit.tag,
    image: ogImage,
    provider: {
      "@type": "Organization",
      name: "ASSEC - Associação dos Servidores da Segurança do Ceará",
      url: "https://assecce.com.br",
    },
    url: canonicalUrl,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Início",
        item: "https://assecce.com.br",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Benefícios",
        item: "https://assecce.com.br/beneficios",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: benefit.title,
        item: canonicalUrl,
      },
    ],
  };

  return (
    <article
      id="benefit-reading-root"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 font-sans animate-none"
    >
      <ReadingProgressBar targetSelector="#benefit-reading-root" />

      {/* JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* Breadcrumb visual */}
      <nav aria-label="Trilha de navegação" className="mb-6">
        <ol className="flex items-center gap-1.5 text-xs text-text-muted flex-wrap">
          <li>
            <Link href="/" className="hover:text-primary transition-colors font-medium">
              Início
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-3 w-3" />
          </li>
          <li>
            <Link href="/beneficios" className="hover:text-primary transition-colors font-medium">
              Benefícios
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-3 w-3" />
          </li>
          <li aria-current="page" className="text-primary font-semibold truncate max-w-[260px] sm:max-w-[360px]">
            {benefit.title}
          </li>
        </ol>
      </nav>

      {/* Back link */}
      <div className="mb-8">
        <Link
          href="/beneficios"
          className="inline-flex items-center gap-2 text-text-muted hover:text-primary font-bold text-xs uppercase tracking-wider transition-colors group"
        >
          <ArrowLeft className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5 duration-200" />
          <span>Voltar para benefícios</span>
        </Link>
      </div>

      {/* Hero Adaptive Image */}
      {resolvedImageSrc ? (
        <div className="rounded-2xl overflow-hidden shadow-md border border-slate-200 mb-8">
          <BenefitImage
            src={resolvedImageSrc}
            alt={benefit.title}
            variant="hero"
            priority
          />
        </div>
      ) : (
        <div className="w-full h-44 bg-gradient-to-br from-primary to-secondary rounded-2xl border border-primary-light flex flex-col items-center justify-center gap-3 mb-8 text-white shadow-sm">
          <div className="p-4 rounded-xl bg-white/10 text-accent border border-white/15">
            <Icon className="h-10 w-10" />
          </div>
          <span className="text-xs font-bold uppercase tracking-widest text-accent">
            Convênio {benefit.tag}
          </span>
        </div>
      )}

      {/* Meta Header */}
      <div className="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-widest mb-5">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${catStyle.text}`}
        >
          <Tag className="h-3.5 w-3.5" />
          {benefit.tag}
        </span>

        {benefit.location && (
          <span className="inline-flex items-center gap-1.5 text-text-muted normal-case tracking-normal font-semibold text-xs sm:text-sm">
            <MapPin className="h-4 w-4 text-accent-dark shrink-0" />
            {benefit.location}
          </span>
        )}
      </div>

      {/* Title */}
      <SplitHeading
        as="h1"
        className="font-serif font-bold text-3xl sm:text-4xl lg:text-5xl text-primary leading-tight mb-6 break-words"
      >
        {benefit.title}
      </SplitHeading>

      {/* Summary / Lead */}
      <div className="bg-slate-50 border-l-4 border-accent p-4 sm:p-5 rounded-r-lg mb-8 shadow-sm">
        <p className="text-text-secondary text-sm sm:text-base font-medium leading-relaxed break-words">
          {benefit.description}
        </p>
      </div>

      {/* Amenities / Structure (when available) */}
      {benefit.amenities && benefit.amenities.length > 0 && (
        <section className="mb-8 p-5 rounded-xl bg-amber-50/50 border border-amber-200/80">
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-900 mb-3">
            Comodidades e Serviços Inclusos
          </h2>
          <div className="flex flex-wrap gap-2">
            {benefit.amenities.map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white text-primary border border-amber-200 px-3 py-1 rounded-full shadow-2xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-support shrink-0" />
                {item}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Detailed Content */}
      {detailsText && (
        <>
          <div className="h-px bg-slate-200 my-8" />
          <section className="mb-12">
            <h2 className="font-serif font-bold text-xl sm:text-2xl text-primary mb-4">
              Detalhes e Condições de Acesso
            </h2>
            {isHtmlDetails ? (
              <div
                className="text-text-secondary text-sm sm:text-base leading-relaxed prose prose-slate max-w-none space-y-5 news-content"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(detailsText) }}
              />
            ) : (
              <div className="text-text-secondary text-sm sm:text-base leading-relaxed whitespace-pre-line break-words">
                {detailsText}
              </div>
            )}
          </section>
        </>
      )}

      {/* Conversion & Share Action Box */}
      <div className="rounded-2xl bg-gradient-to-r from-primary via-primary-light to-secondary text-white p-6 sm:p-8 shadow-lg mb-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-primary-light">
        <div className="space-y-1.5 max-w-xl">
          <span className="text-[11px] font-bold uppercase tracking-widest text-accent">
            Exclusivo para Associados ASSEC
          </span>
          <h3 className="font-serif font-bold text-xl sm:text-2xl text-white">
            Quer aproveitar este benefício?
          </h3>
          <p className="text-xs sm:text-sm text-gray-200 leading-relaxed">
            Faça sua pré-associação online em poucos instantes ou fale com nossa equipe de atendimento pelo WhatsApp.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-3 shrink-0">
          <Link
            href="/associe-se"
            className="inline-flex items-center justify-center gap-2 bg-accent text-primary hover:bg-accent-light font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-lg shadow transition-colors"
          >
            <span>Quero este benefício</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20BA56] text-white font-bold text-xs uppercase tracking-wider px-5 py-3 rounded-lg shadow transition-colors"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Tirar Dúvidas</span>
          </a>
        </div>
      </div>

      {/* Footer Share Box */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50 border border-slate-200 rounded-lg p-5 mb-12">
        <div className="space-y-1">
          <h4 className="font-serif font-bold text-sm text-primary">
            Indique este convênio a um colega
          </h4>
          <p className="text-text-muted text-xs">
            Compartilhe este benefício oficial com outros servidores da segurança pública.
          </p>
        </div>
        <ShareButton
          basePath="beneficios"
          article={{
            id: benefit.id,
            title: benefit.title,
            summary: benefit.description,
            coverImage: benefit.image,
            type: benefit.tag,
            createdAt: benefit.createdAt || new Date().toISOString(),
          }}
        />
      </div>

      {/* Related Benefits */}
      {relatedBenefits.length > 0 && (
        <section className="pt-8 border-t border-slate-200">
          <div className="flex items-center justify-between mb-6 gap-4">
            <div>
              <span className="text-accent-dark uppercase tracking-widest text-[11px] font-bold">
                Continue Explorando
              </span>
              <h2 className="font-serif font-bold text-2xl text-primary mt-1">
                Outros Benefícios Relacionados
              </h2>
            </div>
            <Link
              href="/beneficios"
              className="text-xs font-bold text-primary hover:text-accent-dark transition-colors inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Ver todos</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedBenefits.map((rel) => {
              const RelIcon = iconMap[rel.icon || ""] || Shield;
              const relImgSrc = rel.image
                ? rel.image.startsWith("data:")
                  ? `/beneficio-imagem/${rel.id}`
                  : rel.image
                : null;
              return (
                <Link
                  key={rel.id}
                  href={`/beneficios/${rel.id}`}
                  className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl"
                >
                  <Card className="h-full flex flex-col justify-between overflow-hidden border border-border border-l-4 border-l-accent-dark p-0 hover:shadow-md [@media(hover:hover)]:hover:-translate-y-0.5 transition-[box-shadow,transform] duration-200">
                    <div>
                      {relImgSrc ? (
                        <BenefitImage
                          src={relImgSrc}
                          alt={rel.title}
                          variant="thumbnail"
                          imageClassName="[@media(hover:hover)]:group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="aspect-[4/3] w-full bg-slate-50 flex items-center justify-center border-b border-border">
                          <div className="p-3 bg-primary text-accent rounded-lg">
                            <RelIcon className="h-6 w-6" />
                          </div>
                        </div>
                      )}
                      <div className="p-4">
                        <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-accent-dark mb-1">
                          {rel.tag}
                        </span>
                        <h3 className="font-serif font-bold text-base text-primary group-hover:text-accent-dark transition-colors line-clamp-2">
                          {rel.title}
                        </h3>
                        <p className="text-xs text-text-secondary mt-1.5 line-clamp-2 leading-relaxed">
                          {rel.description}
                        </p>
                      </div>
                    </div>
                    <div className="px-4 pb-4 pt-2 border-t border-border/60 flex items-center justify-between text-xs font-bold text-primary group-hover:text-accent-dark">
                      <span>Ver detalhes</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </article>
  );
}
