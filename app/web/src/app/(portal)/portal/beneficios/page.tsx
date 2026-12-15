"use client";

import * as React from "react";
import Link from "next/link";
import { BenefitImage } from "@/components/ui/BenefitImage";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  MapPin,
  Heart,
  Shield,
  Key,
  ShieldCheck,
  Landmark,
  Eye,
  ExternalLink,
  Search,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
} from "@/components/portal/ui";

interface BenefitItem {
  id: string;
  title: string;
  tag: string;
  description: string;
  details?: string;
  image?: string;
  icon?: string;
  location?: string;
  amenities: string[];
  active: boolean;
}

const categoryColors: Record<string, string> = {
  "jurídico": "bg-blue-50 text-blue-700 border-blue-200",
  "saúde": "bg-green-50 text-green-700 border-green-200",
  "educação": "bg-purple-50 text-purple-700 border-purple-200",
  "lazer": "bg-amber-50 text-amber-700 border-amber-200",
  "assistência": "bg-slate-50 text-slate-700 border-slate-200",
};

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Shield: Shield,
  Heart: Heart,
  Key: Key,
  ShieldCheck: ShieldCheck,
  Landmark: Landmark,
};

function getBenefitIcon(iconName?: string) {
  return iconMap[iconName || "Shield"] || Shield;
}

export default function BenefitsReadOnlyPage() {
  const [benefits, setBenefits] = React.useState<BenefitItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterActive, setFilterActive] = React.useState("all");
  const [filterCategory, setFilterCategory] = React.useState("all");
  const [selectedBenefit, setSelectedBenefit] = React.useState<BenefitItem | null>(null);

  const fetchBenefits = async () => {
    try {
      const res = await apiFetch("/benefits?all=true");
      if (res.ok) {
        const data = await res.json();
        setBenefits(data);
      }
    } catch (err) {
      console.error("Failed to load benefits:", err);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchBenefits();
  }, []);

  const filteredBenefits = benefits.filter((b) => {
    const matchesSearch =
      b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.tag.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.location && b.location.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesActive =
      filterActive === "all" ||
      (filterActive === "active" && b.active) ||
      (filterActive === "inactive" && !b.active);

    const matchesCategory =
      filterCategory === "all" ||
      b.tag.toLowerCase() === filterCategory.toLowerCase();

    return matchesSearch && matchesActive && matchesCategory;
  });

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Convênios e benefícios"
        description="Consulte a lista de parcerias, assistência e unidades de lazer disponíveis para associados."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Convênios e benefícios" },
        ]}
      />

      {/* Filters */}
      <PortalCard bodyClassName="p-4 sm:px-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por nome, categoria ou descrição..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className={PORTAL_SELECT_CLS}
            >
              <option value="all">Todas as categorias</option>
              <option value="Saúde">Saúde</option>
              <option value="Jurídico">Jurídico</option>
              <option value="Lazer">Lazer</option>
              <option value="Educação">Educação</option>
              <option value="Assistência">Assistência</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value)}
              className={PORTAL_SELECT_CLS}
            >
              <option value="all">Todos os status</option>
              <option value="active">Ativos</option>
              <option value="inactive">Rascunhos / Inativos</option>
            </select>
          </div>
        </div>
      </PortalCard>

      {/* Card Grid */}
      {loading ? (
        <PortalCard>
          <PortalTableSkeleton rows={4} cols={3} />
        </PortalCard>
      ) : filteredBenefits.length === 0 ? (
        <PortalCard>
          <div className="py-10 text-center text-[#6B7280] text-sm">
            Nenhum benefício ou convênio encontrado com os filtros selecionados.
          </div>
        </PortalCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBenefits.map((benefit) => {
            const IconComponent = getBenefitIcon(benefit.icon);
            const tagStyle = categoryColors[benefit.tag.toLowerCase()] || "bg-slate-50 text-slate-700 border-slate-200";

            return (
              <div
                key={benefit.id}
                className="flex flex-col border border-[#E6E8F0] rounded-xl bg-white overflow-hidden hover:border-[#CBD5E1] transition-colors"
              >
                {benefit.image ? (
                  <div className="border-b border-[#F0F1F6]">
                    <BenefitImage
                      src={benefit.image.startsWith("data:") ? `/beneficio-imagem/${benefit.id}` : benefit.image}
                      alt={benefit.title}
                      variant="card"
                    />
                  </div>
                ) : (
                  <div className="aspect-[16/10] w-full bg-[#FAFBFD] flex items-center justify-center border-b border-[#F0F1F6]">
                    <IconComponent className="h-11 w-11 text-[#CBD5E1]" />
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col space-y-3.5">
                  <div>
                    <div className="flex justify-between items-center mb-2 gap-2">
                      <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${tagStyle}`}>
                        {benefit.tag}
                      </span>
                      {!benefit.active && (
                        <StatusBadge label="Rascunho" variant="neutral" />
                      )}
                    </div>
                    <h3 className="font-semibold text-[#111827] text-base line-clamp-1">{benefit.title}</h3>
                    <p className="text-xs text-[#6B7280] mt-1.5 line-clamp-3 leading-relaxed">{benefit.description}</p>
                  </div>

                  {benefit.tag === "Lazer" && benefit.location && (
                    <div className="flex items-center gap-1.5 text-xs text-[#4B5563]">
                      <MapPin className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
                      <span className="truncate">{benefit.location}</span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#F0F1F6] mt-auto flex items-center justify-between gap-2">
                    {benefit.active ? (
                      <Link
                        href={`/beneficios/${benefit.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-[#6B7280] hover:text-[#1D4ED8] inline-flex items-center gap-1"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Página pública</span>
                      </Link>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedBenefit(benefit)}
                      className={PORTAL_SECONDARY_BTN}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Visualizar</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details Modal */}
      {selectedBenefit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => setSelectedBenefit(null)}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden border border-[#E6E8F0] flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-xs font-medium text-[#1D4ED8]">
                  Ficha do convênio
                </span>
                <h3 className="font-semibold text-base text-[#111827] mt-0.5 truncate">
                  {selectedBenefit.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBenefit(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {selectedBenefit.image && (
                <div className="w-full overflow-hidden rounded-xl border border-[#E6E8F0]">
                  <BenefitImage
                    src={selectedBenefit.image.startsWith("data:") ? `/beneficio-imagem/${selectedBenefit.id}` : selectedBenefit.image}
                    alt={selectedBenefit.title}
                    variant="hero"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-xs">
                <StatusBadge
                  label={`Categoria: ${selectedBenefit.tag}`}
                  variant="info"
                  dot={false}
                />
                {!selectedBenefit.active && (
                  <StatusBadge label="Rascunho" variant="warning" />
                )}
              </div>

              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-[#4B5563]">Descrição resumida</h4>
                <p className="text-sm text-[#111827] leading-relaxed">{selectedBenefit.description}</p>
              </div>

              {selectedBenefit.details && (
                <div className="space-y-1.5 border-t border-[#F0F1F6] pt-4">
                  <h4 className="text-xs font-semibold text-[#4B5563]">Termos e detalhes de acesso</h4>
                  {/<[a-z][\s\S]*>/i.test(selectedBenefit.details) ? (
                    <div
                      className="text-sm text-[#4B5563] leading-relaxed prose prose-sm prose-slate max-w-none news-content"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedBenefit.details) }}
                    />
                  ) : (
                    <p className="text-sm text-[#4B5563] leading-relaxed whitespace-pre-line">{selectedBenefit.details}</p>
                  )}
                </div>
              )}

              {selectedBenefit.tag === "Lazer" && (
                <>
                  {selectedBenefit.location && (
                    <div className="space-y-1.5 border-t border-[#F0F1F6] pt-4">
                      <h4 className="text-xs font-semibold text-[#4B5563]">Localização</h4>
                      <div className="flex items-center gap-1.5 text-sm text-[#111827]">
                        <MapPin className="h-4 w-4 text-[#1D4ED8] shrink-0" />
                        <span>{selectedBenefit.location}</span>
                      </div>
                    </div>
                  )}

                  {selectedBenefit.amenities && selectedBenefit.amenities.length > 0 && (
                    <div className="space-y-2 border-t border-[#F0F1F6] pt-4">
                      <h4 className="text-xs font-semibold text-[#4B5563]">Comodidades / estrutura</h4>
                      <div className="flex flex-wrap gap-2">
                        {selectedBenefit.amenities.map((item, index) => (
                          <StatusBadge key={index} label={item} variant="success" dot={false} />
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#F0F1F6] bg-[#FAFBFD] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedBenefit(null)}
                className={PORTAL_SECONDARY_BTN}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
