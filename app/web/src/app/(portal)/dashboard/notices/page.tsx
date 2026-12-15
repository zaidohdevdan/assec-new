"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { RichTextEditor } from "@/components/ui/RichTextEditor";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  Calendar,
  Trash2,
  Plus,
  X,
  Edit3,
  ImageIcon,
  Share2,
  Copy,
  Check,
  Tag,
  Eye,
  FileText,
  Upload,
  Globe,
  ToggleLeft,
  ToggleRight,
  Newspaper,
  AlertTriangle,
  AlignLeft,
  Loader2,
  Search,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { uploadImageDataUrl } from "@/lib/image";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

// ─── Types ────────────────────────────────────────────────────────────────────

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

// ─── Constants ────────────────────────────────────────────────────────────────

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

const NOTICE_DRAFT_KEY = "assec:notice-draft";

// ─── Main Component ───────────────────────────────────────────────────────────

export default function NoticesManagementPage() {
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  // ── List state ──────────────────────────────────────────────────────────────
  const [notices, setNotices] = React.useState<NoticeItem[]>([]);
  const [listLoading, setListLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterType, setFilterType] = React.useState("all");

  // ── Form state ──────────────────────────────────────────────────────────────
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingNotice, setEditingNotice] = React.useState<NoticeItem | null>(null);
  const [formLoading, setFormLoading] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // ── Field state ─────────────────────────────────────────────────────────────
  const [fTitle, setFTitle] = React.useState("");
  const [fSummary, setFSummary] = React.useState("");
  const [fCategory, setFCategory] = React.useState<string>("Institucional");
  const [fTags, setFTags] = React.useState<string[]>([]);
  const [fTagInput, setFTagInput] = React.useState("");
  const [fCoverImage, setFCoverImage] = React.useState("");
  const [fImageUrlInput, setFImageUrlInput] = React.useState("");
  const [fImageMode, setFImageMode] = React.useState<"url" | "upload">("url");
  const [fActive, setFActive] = React.useState(true);
  const [fSendPush, setFSendPush] = React.useState(false);

  // ── Editor (Tiptap) ─────────────────────────────────────────────────────────
  const [editorHtml, setEditorHtml] = React.useState("");
  const [previewMode, setPreviewMode] = React.useState(false);
  const [draftRestored, setDraftRestored] = React.useState(false);

  // ── Share ───────────────────────────────────────────────────────────────────
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  // ── API Calls ───────────────────────────────────────────────────────────────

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

  React.useEffect(() => { fetchNotices(); }, [fetchNotices]);

  // ── Form helpers ────────────────────────────────────────────────────────────

  const resetForm = () => {
    setFTitle(""); setFSummary(""); setFCategory("Institucional");
    setFTags([]); setFTagInput(""); setFCoverImage("");
    setFImageUrlInput(""); setFActive(true); setFSendPush(false); setSubmitError(null);
    setPreviewMode(false);
    setEditorHtml("");
    setDraftRestored(false);
  };

  const clearSavedDraft = () => {
    try {
      localStorage.removeItem(NOTICE_DRAFT_KEY);
    } catch {
      // ignore storage errors
    }
    setDraftRestored(false);
  };

  const openNew = () => {
    setEditingNotice(null);
    resetForm();
    try {
      const raw = localStorage.getItem(NOTICE_DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as {
          title?: string;
          summary?: string;
          category?: string;
          tags?: string[];
          content?: string;
        };
        const hasData =
          !!draft.title?.trim() ||
          !!draft.summary?.trim() ||
          (!!draft.content && draft.content !== "<p></p>");
        if (hasData) {
          setFTitle(draft.title ?? "");
          setFSummary(draft.summary ?? "");
          setFCategory(draft.category || "Institucional");
          setFTags(Array.isArray(draft.tags) ? draft.tags : []);
          setEditorHtml(draft.content ?? "");
          setDraftRestored(true);
        }
      }
    } catch {
      // ignore malformed draft
    }
    setFormOpen(true);
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };

  // Auto-save draft while creating a new notice
  React.useEffect(() => {
    if (!formOpen || editingNotice) return;
    const timer = setTimeout(() => {
      try {
        const hasData =
          !!fTitle.trim() ||
          !!fSummary.trim() ||
          fTags.length > 0 ||
          (!!editorHtml && editorHtml !== "<p></p>");
        if (!hasData) return;
        localStorage.setItem(
          NOTICE_DRAFT_KEY,
          JSON.stringify({
            title: fTitle,
            summary: fSummary,
            category: fCategory,
            tags: fTags,
            content: editorHtml,
          })
        );
      } catch {
        // ignore quota errors
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [formOpen, editingNotice, fTitle, fSummary, fCategory, fTags, editorHtml]);

  const openEdit = (n: NoticeItem) => {
    setEditingNotice(n);
    setFTitle(n.title);
    setFSummary(n.summary ?? "");
    setFCategory(n.type);
    setFTags(n.tags ?? []);
    setFCoverImage(n.coverImage ?? "");
    setFImageUrlInput(n.coverImage ?? "");
    setFActive(n.active);
    setSubmitError(null);
    setPreviewMode(false);
    setEditorHtml(n.content);
    setFormOpen(true);
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };

  const cancelForm = () => {
    setEditingNotice(null);
    setFormOpen(false);
    resetForm();
  };

  // ── Tags ────────────────────────────────────────────────────────────────────

  const commitTag = () => {
    const t = fTagInput.trim().toLowerCase().replace(/[\s,]+/g, "-");
    if (t && !fTags.includes(t)) setFTags((p) => [...p, t]);
    setFTagInput("");
  };

  const removeTag = (t: string) => setFTags((p) => p.filter((x) => x !== t));

  // ── Image ───────────────────────────────────────────────────────────────────

  /**
   * Redimensiona e recorta a imagem para proporção 16:9 (1280×720 px) usando
   * Canvas API. O crop é centralizado — a imagem nunca fica distorcida.
   * Retorna uma string base64 (image/webp ou jpeg, qualidade 0.75).
   */
  const normalizeImage = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const TARGET_W = 1280;
      const TARGET_H = 720; // 16:9

      const img = new Image();
      const objectUrl = URL.createObjectURL(file);

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        const srcW = img.naturalWidth;
        const srcH = img.naturalHeight;

        const srcRatio = srcW / srcH;
        const tgtRatio = TARGET_W / TARGET_H;

        let cropW: number, cropH: number, cropX: number, cropY: number;

        if (srcRatio > tgtRatio) {
          cropH = srcH;
          cropW = Math.round(srcH * tgtRatio);
          cropX = Math.round((srcW - cropW) / 2);
          cropY = 0;
        } else {
          cropW = srcW;
          cropH = Math.round(srcW / tgtRatio);
          cropX = 0;
          cropY = Math.round((srcH - cropH) / 2);
        }

        const canvas = document.createElement("canvas");
        canvas.width = TARGET_W;
        canvas.height = TARGET_H;
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("Canvas não suportado")); return; }

        ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, TARGET_W, TARGET_H);

        let finalFormat = "image/webp";
        try {
          const testCanvas = document.createElement("canvas");
          if (!testCanvas.toDataURL("image/webp").startsWith("data:image/webp")) {
            finalFormat = "image/jpeg";
          }
        } catch {
          finalFormat = "image/jpeg";
        }

        resolve(canvas.toDataURL(finalFormat, 0.75));
      };

      img.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Falha ao carregar imagem")); };
      img.src = objectUrl;
    });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      const b64 = await normalizeImage(file);
      const uploadedUrl = await uploadImageDataUrl(b64, "notices");
      setFCoverImage(uploadedUrl);
      setFImageUrlInput("");
    } catch (err) {
      console.error("Falha ao processar imagem:", err);
      setSubmitError(
        (err as Error).message || "Não foi possível processar a imagem. Tente outro arquivo."
      );
    }
  };

  // ── Submit ──────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim()) { setSubmitError("O título é obrigatório."); return; }
    if (!editorHtml || editorHtml === "<p></p>" || editorHtml.trim() === "") {
      setSubmitError("O conteúdo não pode estar vazio.");
      return;
    }

    const payload = {
      title: fTitle.trim(),
      summary: fSummary.trim() || null,
      content: sanitizeHtml(editorHtml),
      type: fCategory,
      tags: fTags,
      coverImage: fCoverImage || null,
      active: fActive,
      ...(!editingNotice && fActive && fSendPush ? { sendPush: true } : {}),
    };

    setFormLoading(true);
    setSubmitError(null);

    try {
      const url = editingNotice ? `/notices/${editingNotice.id}` : "/notices";
      const method = editingNotice ? "PUT" : "POST";

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        if (!editingNotice) clearSavedDraft();
        cancelForm();
        await fetchNotices();
      } else {
        const err = await res.json();
        setSubmitError(err?.message ?? "Erro ao salvar comunicado.");
      }
    } catch {
      setSubmitError("Erro de conexão. Verifique se o servidor backend está ativo.");
    } finally {
      setFormLoading(false);
    }
  };

  const onDelete = async (id: string) => {
    const ok = await confirm({
      title: "Excluir Comunicado?",
      description:
        "Tem certeza que deseja excluir permanentemente este comunicado?",
      confirmLabel: "Excluir Comunicado",
    });
    if (!ok) return;
    setListLoading(true);
    try {
      await apiFetch(`/notices/${id}`, { method: "DELETE" });
      await fetchNotices();
    } catch (err) {
      console.error("Delete failed:", err);
    } finally {
      setListLoading(false);
    }
  };

  const handleShare = async (id: string) => {
    const url = getShareUrl(id);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // ── Filter ──────────────────────────────────────────────────────────────────

  const filtered = notices.filter((n) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      n.title.toLowerCase().includes(q) ||
      (n.summary ?? "").toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.tags.some((t) => t.toLowerCase().includes(q));
    const matchCat = filterType === "all" || n.type === filterType;
    return matchSearch && matchCat;
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Gerenciar avisos e notícias"
        description="Publique comunicados com editor avançado, imagens de capa, tags e compartilhamento direto."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Avisos e notícias" },
        ]}
        actions={
          <button
            type="button"
            onClick={formOpen ? cancelForm : openNew}
            className={formOpen ? PORTAL_SECONDARY_BTN : PORTAL_PRIMARY_BTN}
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{formOpen ? "Cancelar" : "Novo comunicado"}</span>
          </button>
        }
      />

      {/* ── FORM ──────────────────────────────────────────────────────────────── */}
      {formOpen && (
        <PortalCard
          title={editingNotice ? "Editar comunicado" : "Novo comunicado"}
          description={editingNotice ? editingNotice.title : "Preencha os dados e publique no portal"}
          icon={<FileText className="h-4 w-4 text-[#1D4ED8]" />}
          action={
            <button
              type="button"
              onClick={() => setFActive((p) => !p)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors shrink-0 ${
                fActive
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                  : "bg-[#F5F6FA] text-[#4B5563] border-[#D8DCE6] hover:bg-[#ECEEF4]"
              }`}
            >
              {fActive ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
              <span>{fActive ? "Publicar" : "Rascunho"}</span>
            </button>
          }
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            {draftRestored && !editingNotice && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                <span>Rascunho recuperado automaticamente do navegador.</span>
                <button
                  type="button"
                  onClick={() => {
                    clearSavedDraft();
                    resetForm();
                  }}
                  className="font-semibold underline hover:text-amber-950"
                >
                  Descartar rascunho
                </button>
              </div>
            )}

            {submitError && (
              <div className="flex items-center gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700" role="alert">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <Input
                  label="Título do comunicado"
                  placeholder="Ex: Assembleia Geral convocada para 15 de junho"
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                />
              </div>
              <div>
                <label className={PORTAL_LABEL_CLS}>Categoria</label>
                <select
                  value={fCategory}
                  onChange={(e) => setFCategory(e.target.value)}
                  className={PORTAL_SELECT_CLS}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={PORTAL_LABEL_CLS}>
                Resumo / subtítulo
                <span className="ml-2 text-xs font-normal text-[#6B7280]">(opcional — aparece como lead no portal)</span>
              </label>
              <textarea
                rows={2}
                placeholder="Uma frase objetiva resumindo o comunicado..."
                value={fSummary}
                onChange={(e) => setFSummary(e.target.value)}
                className="flex w-full rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 resize-none"
              />
            </div>

            <div>
              <label className={`${PORTAL_LABEL_CLS} flex items-center gap-1.5`}>
                <Tag className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Tags</span>
                <span className="text-xs font-normal text-[#6B7280]">(Enter ou vírgula para confirmar)</span>
              </label>
              <div className="flex flex-wrap gap-2 min-h-[42px] p-2 rounded-lg border border-[#D8DCE6] bg-white focus-within:border-[#1D4ED8] focus-within:ring-2 focus-within:ring-[#1D4ED8]/15 cursor-text">
                {fTags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 bg-[#EFF4FF] text-[#1D4ED8] text-xs font-medium px-2.5 py-0.5 rounded-full"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => removeTag(t)}
                      className="ml-0.5 hover:text-rose-600 transition-colors focus-visible:outline-none"
                      aria-label={`Remover tag ${t}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
                <input
                  type="text"
                  value={fTagInput}
                  onChange={(e) => setFTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commitTag(); }
                  }}
                  onBlur={commitTag}
                  placeholder={fTags.length === 0 ? "urgente, convocação, jurídico..." : ""}
                  className="flex-1 min-w-[120px] text-sm bg-transparent outline-none text-[#111827] placeholder:text-[#9CA3AF]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className={`${PORTAL_LABEL_CLS} flex items-center gap-1.5 mb-0`}>
                <ImageIcon className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Imagem de capa</span>
              </label>

              <div className="inline-flex bg-[#F5F6FA] p-1 rounded-lg border border-[#E6E8F0] gap-1">
                {(["url", "upload"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFImageMode(m)}
                    className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded-md transition-colors ${
                      fImageMode === m
                        ? "bg-white text-[#111827] font-semibold shadow-sm"
                        : "text-[#6B7280] font-medium hover:text-[#111827]"
                    }`}
                  >
                    {m === "url" ? <Globe className="h-3.5 w-3.5" /> : <Upload className="h-3.5 w-3.5" />}
                    <span>{m === "url" ? "URL externa" : "Upload de arquivo"}</span>
                  </button>
                ))}
              </div>

              {fImageMode === "url" ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    placeholder="https://exemplo.com/imagem.jpg"
                    value={fImageUrlInput}
                    onChange={(e) => setFImageUrlInput(e.target.value)}
                    className={`${PORTAL_INPUT_CLS} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => setFCoverImage(fImageUrlInput.trim())}
                    className={PORTAL_SECONDARY_BTN}
                  >
                    Usar como capa
                  </button>
                </div>
              ) : (
                <label className="flex items-center gap-4 cursor-pointer border border-dashed border-[#D8DCE6] rounded-xl p-5 bg-[#FAFBFD] hover:border-[#1D4ED8] transition-colors">
                  <Upload className="h-6 w-6 text-[#6B7280] shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-[#111827]">Clique para selecionar arquivo</p>
                    <p className="text-xs text-[#6B7280] mt-0.5">PNG, JPG, WebP, GIF — máx. recomendado: 2 MB</p>
                  </div>
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              )}

              {fCoverImage && (
                <div className="relative mt-1 group w-full max-w-xl overflow-hidden rounded-xl border border-[#E6E8F0]" style={{ aspectRatio: "16/9" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={fCoverImage}
                    alt="Prévia da capa"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => { setFCoverImage(""); setFImageUrlInput(""); }}
                    className="absolute top-2 right-2 bg-rose-600 text-white rounded-full p-1.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
                    title="Remover imagem de capa"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <span className="absolute bottom-2 left-2 bg-black/65 text-white text-[11px] font-medium px-2.5 py-0.5 rounded-md">
                    Capa
                  </span>
                </div>
              )}
            </div>

            {/* ── Rich Text Editor (Tiptap) ──────────────────────────────────────── */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className={`${PORTAL_LABEL_CLS} flex items-center gap-1.5 mb-0`}>
                  <AlignLeft className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span>Corpo da notícia</span>
                </label>
                <button
                  type="button"
                  onClick={() => setPreviewMode((p) => !p)}
                  className={PORTAL_SECONDARY_BTN}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{previewMode ? "Editar" : "Prévia"}</span>
                </button>
              </div>

              {!previewMode ? (
                <RichTextEditor
                  value={editorHtml}
                  onChange={setEditorHtml}
                  minHeight={280}
                />
              ) : (
                <div
                  className="min-h-[280px] px-5 py-4 border border-[#E6E8F0] rounded-xl bg-[#FAFBFD] news-content prose prose-sm max-w-none text-[#111827] text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(editorHtml) }}
                />
              )}

              <p className="text-[11px] text-[#6B7280] flex flex-wrap gap-x-4 gap-y-1">
                <span><kbd className="bg-[#F5F6FA] border border-[#E6E8F0] px-1 rounded font-mono">Ctrl+B</kbd> Negrito</span>
                <span><kbd className="bg-[#F5F6FA] border border-[#E6E8F0] px-1 rounded font-mono">Ctrl+I</kbd> Itálico</span>
                <span><kbd className="bg-[#F5F6FA] border border-[#E6E8F0] px-1 rounded font-mono">Ctrl+U</kbd> Sublinhado</span>
                <span><kbd className="bg-[#F5F6FA] border border-[#E6E8F0] px-1 rounded font-mono">Ctrl+Z</kbd> Desfazer</span>
                <span><kbd className="bg-[#F5F6FA] border border-[#E6E8F0] px-1 rounded font-mono">Esc</kbd> Sair da tela cheia</span>
              </p>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-4 border-t border-[#F0F1F6]">
              <div className="space-y-1.5">
                <p className="text-xs text-[#6B7280]">
                  {fActive
                    ? "Este comunicado ficará visível publicamente no portal."
                    : "Este comunicado ficará salvo como rascunho (oculto)."}
                </p>
                {!editingNotice && fActive && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-[#111827] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fSendPush}
                      onChange={(e) => setFSendPush(e.target.checked)}
                      className="h-4 w-4 rounded border-[#D8DCE6] text-[#1D4ED8] focus:ring-[#1D4ED8]"
                    />
                    <span>Notificar associados via Push ao publicar</span>
                  </label>
                )}
              </div>
              <div className="flex gap-2.5">
                {editingNotice && (
                  <button
                    type="button"
                    onClick={cancelForm}
                    className={PORTAL_SECONDARY_BTN}
                  >
                    Cancelar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={formLoading}
                  className={PORTAL_PRIMARY_BTN}
                >
                  {formLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {editingNotice
                      ? "Salvar alterações"
                      : fActive
                      ? "Publicar comunicado"
                      : "Salvar rascunho"}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </PortalCard>
      )}

      {/* ── Notices list with integrated filters ────────────────────────────── */}
      <PortalCard
        title="Comunicados cadastrados"
        description={
          filtered.length > 0
            ? `${filtered.length} comunicado${filtered.length !== 1 ? "s" : ""}${
                filterType !== "all" ? ` em ${filterType}` : ""
              }${searchQuery ? ` correspondendo a "${searchQuery}"` : ""}`
            : undefined
        }
        noPadding
      >
        <div className="p-4 sm:px-5 border-b border-[#F0F1F6] flex flex-col sm:flex-row gap-3 justify-between items-center">
          <div className="w-full sm:max-w-md relative flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por título, resumo, conteúdo ou tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>
          <div className="w-full sm:w-56 flex gap-2 items-center">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className={PORTAL_SELECT_CLS}
            >
              <option value="all">Todas as categorias</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="hidden sm:grid grid-cols-[auto_1fr_auto] gap-4 px-5 py-3 bg-[#FAFBFD] border-b border-[#E6E8F0] text-xs font-medium text-[#6B7280]">
          <span className="w-24">Capa</span>
          <span>Comunicado</span>
          <span className="w-40 text-right">Ações</span>
        </div>

        {listLoading && notices.length === 0 ? (
          <div className="p-5">
            <PortalTableSkeleton rows={5} cols={4} />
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
                  className={`flex flex-col sm:flex-row sm:items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[#F8F9FC] transition-colors border-l-4 ${style.border}`}
                >
                  <div
                    className="overflow-hidden rounded-lg border border-[#E6E8F0] shrink-0 w-full sm:w-24"
                    style={{ aspectRatio: "16/9" }}
                  >
                    {notice.coverImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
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
                      {notice.tags.slice(0, 3).map((t) => (
                        <span key={t} className="text-[11px] text-[#6B7280]">
                          #{t}
                        </span>
                      ))}
                    </div>
                    <p className="font-semibold text-[#111827] text-sm truncate" title={notice.title}>
                      {notice.title}
                    </p>
                    {notice.summary && (
                      <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-1">{notice.summary}</p>
                    )}
                    <div className="flex items-center gap-1.5 text-[#6B7280] text-xs mt-1">
                      <Calendar className="h-3 w-3 text-[#9CA3AF]" />
                      <span>{new Date(notice.createdAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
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
                        <><Check className="h-3.5 w-3.5" /> Copiado</>
                      ) : (
                        <><Copy className="h-3.5 w-3.5" /><Share2 className="h-3 w-3" /> Link</>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEdit(notice)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-[#ECEEF4] transition-colors"
                      title="Editar"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDelete(notice.id)}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                      title="Excluir"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </PortalCard>
      {ConfirmDialogModal}
    </div>
  );
}
