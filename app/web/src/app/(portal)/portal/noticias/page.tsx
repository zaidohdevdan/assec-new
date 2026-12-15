"use client";

import * as React from "react";
import {
  Calendar,
  Eye,
  Newspaper,
  ImageIcon,
  Copy,
  Check,
  Search,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
} from "@/components/portal/ui";

interface NoticeItem {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  type: string;
  tags: string[];
  coverImage: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

const CATEGORIES = ["Institucional", "Jurídico", "Lazer", "Parcerias", "Urgente"] as const;

const categoryColors: Record<string, { pill: string; border: string }> = {
  Institucional: { pill: "bg-slate-100 text-slate-700", border: "border-l-slate-400" },
  Jurídico:      { pill: "bg-amber-50 text-amber-700",  border: "border-l-amber-500" },
  Lazer:         { pill: "bg-emerald-50 text-emerald-700", border: "border-l-emerald-500" },
  Parcerias:     { pill: "bg-blue-50 text-blue-700",    border: "border-l-blue-500" },
  Urgente:       { pill: "bg-red-50 text-red-700",      border: "border-l-red-500" },
};

function getCategoryStyle(type: string) {
  return categoryColors[type] ?? { pill: "bg-slate-100 text-slate-600", border: "border-l-slate-300" };
}

function getShareUrl(id: string): string {
  if (typeof window === "undefined") return `/noticias/${id}`;
  return `${window.location.origin}/noticias/${id}`;
}

export default function NoticesReadOnlyPage() {
  const [notices, setNotices] = React.useState<NoticeItem[]>([]);
  const [listLoading, setListLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterType, setFilterType] = React.useState("all");
  const [selectedNotice, setSelectedNotice] = React.useState<NoticeItem | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const fetchNotices = React.useCallback(async () => {
    setListLoading(true);
    try {
      const res = await apiFetch("/notices?all=true");
      if (res.ok) setNotices(await res.json());
    } catch (err) {
      console.error("Failed to load notices:", err);
    } finally {
      setListLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

  const handleShare = async (id: string) => {
    const url = getShareUrl(id);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Failed to copy link:", err);
    }
  };

  const filtered = notices.filter((n) => {
    const matchesSearch =
      n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (n.summary ?? "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === "all" || n.type === filterType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Notícias e avisos"
        description="Acompanhe todos os comunicados e boletins publicados pela ASSEC Ceará."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Notícias e avisos" },
        ]}
      />

      <PortalCard
        title="Comunicados institucionais"
        description={
          filtered.length > 0
            ? `${filtered.length} comunicado${filtered.length !== 1 ? "s" : ""}${
                filterType !== "all" ? ` em ${filterType}` : ""
              }${searchQuery ? ` correspondendo a "${searchQuery}"` : ""}`
            : undefined
        }
        noPadding
      >
        <div className="p-4 sm:px-5 border-b border-[#F0F1F6] grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-3 relative flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por título ou resumo..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>
          <div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className={PORTAL_SELECT_CLS}
            >
              <option value="all">Todas as categorias</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="hidden sm:grid grid-cols-[auto_1fr_auto] gap-4 px-5 py-3 bg-[#FAFBFD] border-b border-[#E6E8F0] text-xs font-medium text-[#6B7280]">
          <span className="w-[88px]">Capa</span>
          <span>Comunicado</span>
          <span className="w-36 text-right">Ações</span>
        </div>

        {listLoading && notices.length === 0 ? (
          <div className="p-5">
            <PortalTableSkeleton rows={5} cols={3} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-14 flex flex-col items-center gap-3 text-[#6B7280] text-sm">
            <Newspaper className="h-8 w-8 text-[#D1D5DB]" />
            <span>Nenhum comunicado encontrado.</span>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F1F6]">
            {filtered.map((notice) => {
              const style = getCategoryStyle(notice.type);
              const isShared = copiedId === notice.id;

              return (
                <div
                  key={notice.id}
                  className={`flex flex-col sm:flex-row sm:items-center gap-4 px-5 py-4 hover:bg-[#F8F9FC] transition-colors border-l-4 ${style.border}`}
                >
                  <div
                    className="shrink-0 w-full sm:w-[88px] overflow-hidden rounded-lg border border-[#E6E8F0]"
                    style={{ aspectRatio: "16/9" }}
                  >
                    {notice.coverImage ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={notice.coverImage}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#F5F6FA] flex items-center justify-center">
                        <ImageIcon className="h-5 w-5 text-[#D1D5DB]" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${style.pill}`}>
                        {notice.type}
                      </span>
                      {!notice.active && (
                        <StatusBadge label="Rascunho" variant="neutral" />
                      )}
                      {notice.tags.slice(0, 4).map((t) => (
                        <span key={t} className="text-[11px] text-[#6B7280]">
                          #{t}
                        </span>
                      ))}
                    </div>
                    <p className="font-semibold text-[#111827] text-sm truncate" title={notice.title}>
                      {notice.title}
                    </p>
                    {notice.summary && (
                      <p className="text-xs text-[#6B7280] mt-0.5 truncate">{notice.summary}</p>
                    )}
                    <div className="flex items-center gap-1.5 text-[#6B7280] text-xs mt-1">
                      <Calendar className="h-3 w-3 text-[#9CA3AF]" />
                      <span>
                        {new Date(notice.createdAt).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleShare(notice.id)}
                      title="Copiar link público"
                      className={`inline-flex items-center gap-1.5 h-8 text-xs font-medium px-2.5 rounded-lg border transition-colors ${
                        isShared
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-[#D8DCE6] bg-white text-[#374151] hover:bg-[#F5F6FA]"
                      }`}
                    >
                      {isShared ? (
                        <>
                          <Check className="h-3.5 w-3.5" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Link
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedNotice(notice)}
                      className={PORTAL_SECONDARY_BTN}
                      title="Visualizar"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Visualizar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PortalCard>

      {/* Read-Only Modal */}
      {selectedNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => setSelectedNotice(null)}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-2xl w-full overflow-hidden border border-[#E6E8F0] flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex justify-between items-center gap-3 shrink-0">
              <div className="min-w-0">
                <span className="text-xs font-medium text-[#1D4ED8]">
                  Visualização de comunicado
                </span>
                <h3 className="font-semibold text-base text-[#111827] mt-0.5 truncate">
                  {selectedNotice.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
              {selectedNotice.coverImage && (
                <div className="w-full max-h-64 overflow-hidden rounded-xl border border-[#E6E8F0]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedNotice.coverImage}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-xs">
                <StatusBadge
                  label={`Categoria: ${selectedNotice.type}`}
                  variant="info"
                  dot={false}
                />
                <StatusBadge
                  label={`Data: ${new Date(selectedNotice.createdAt).toLocaleDateString("pt-BR")}`}
                  variant="neutral"
                  dot={false}
                />
                {!selectedNotice.active && (
                  <StatusBadge label="Rascunho" variant="warning" />
                )}
              </div>

              {selectedNotice.summary && (
                <p className="font-medium text-sm text-[#4B5563] border-l-4 border-[#1D4ED8] pl-3">
                  {selectedNotice.summary}
                </p>
              )}

              <div
                className="news-content prose prose-slate max-w-none text-sm text-[#111827] mt-4 border-t border-[#F0F1F6] pt-4"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedNotice.content) }}
              />
            </div>

            <div className="px-5 py-3.5 border-t border-[#F0F1F6] bg-[#FAFBFD] flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setSelectedNotice(null)}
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
