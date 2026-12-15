"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "sonner";
import {
  Youtube,
  Trash2,
  Plus,
  X,
  Edit3,
  Eye,
  AlertTriangle,
  Play,
  ToggleLeft,
  ToggleRight,
  ExternalLink,
  Loader2,
  Search,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
} from "@/components/portal/ui";

interface VideoItem {
  id: string;
  title: string;
  youtubeUrl: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

function getYouTubeId(url: string): string | null {
  if (!url) return null;
  // Expressão regular para obter o ID do vídeo de vários formatos de URL do YouTube
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
  const match = url.match(regExp);
  return match && match[2].length === 11 ? match[2] : null;
}

export default function VideosManagementPage() {
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  const [videos, setVideos] = React.useState<VideoItem[]>([]);
  const [listLoading, setListLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");

  // Form State
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingVideo, setEditingVideo] = React.useState<VideoItem | null>(null);
  const [formLoading, setFormLoading] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // Field State
  const [fTitle, setFTitle] = React.useState("");
  const [fYoutubeUrl, setFYoutubeUrl] = React.useState("");
  const [fActive, setFActive] = React.useState(true);

  const fetchVideos = React.useCallback(async () => {
    setListLoading(true);
    try {
      const res = await apiFetch("/videos?all=true");
      if (res.ok) {
        setVideos(await res.json());
      }
    } catch (err) {
      console.error("Erro ao carregar vídeos:", err);
    } finally {
      setListLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  const resetForm = () => {
    setFTitle("");
    setFYoutubeUrl("");
    setFActive(true);
    setSubmitError(null);
  };

  const openNew = () => {
    setEditingVideo(null);
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (video: VideoItem) => {
    setEditingVideo(video);
    setFTitle(video.title);
    setFYoutubeUrl(video.youtubeUrl);
    setFActive(video.active);
    setSubmitError(null);
    setFormOpen(true);
  };

  const cancelForm = () => {
    setEditingVideo(null);
    setFormOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!fTitle.trim()) {
      setSubmitError("O título do vídeo é obrigatório.");
      return;
    }

    const videoId = getYouTubeId(fYoutubeUrl);
    if (!videoId) {
      setSubmitError("URL do YouTube inválida. Insira uma URL válida de vídeo ou Shorts do YouTube.");
      return;
    }

    const payload = {
      title: fTitle.trim(),
      youtubeUrl: fYoutubeUrl.trim(),
      active: fActive,
    };

    setFormLoading(true);
    try {
      const url = editingVideo ? `/videos/${editingVideo.id}` : "/videos";
      const method = editingVideo ? "PUT" : "POST";

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        cancelForm();
        await fetchVideos();
      } else {
        const err = await res.json();
        setSubmitError(err?.message ?? "Erro ao salvar o vídeo.");
      }
    } catch {
      setSubmitError("Erro de conexão. Verifique se o servidor backend está ativo.");
    } finally {
      setFormLoading(false);
    }
  };

  const onDelete = async (id: string) => {
    const ok = await confirm({
      title: "Excluir Vídeo?",
      description: "Tem certeza que deseja excluir permanentemente este vídeo?",
      confirmLabel: "Excluir Vídeo",
    });
    if (!ok) return;
    setListLoading(true);
    try {
      const res = await apiFetch(`/videos/${id}`, { method: "DELETE" });
      if (res.ok) {
        await fetchVideos();
      } else {
        toast.error("Erro ao excluir vídeo.");
      }
    } catch (err) {
      console.error("Delete failed:", err);
    } finally {
      setListLoading(false);
    }
  };

  const videoIdPreview = getYouTubeId(fYoutubeUrl);

  const filtered = videos.filter((v) => {
    const q = searchQuery.toLowerCase();
    return v.title.toLowerCase().includes(q) || v.youtubeUrl.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Gerenciar vídeos (Shorts)"
        description="Publique e organize vídeos curtos no formato vertical (Shorts) direto na página inicial."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Vídeos (Shorts)" },
        ]}
        actions={
          <button
            type="button"
            onClick={formOpen ? cancelForm : openNew}
            className={formOpen ? PORTAL_SECONDARY_BTN : PORTAL_PRIMARY_BTN}
          >
            {formOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            <span>{formOpen ? "Cancelar" : "Adicionar vídeo"}</span>
          </button>
        }
      />

      {/* FORM SECTION */}
      {formOpen && (
        <PortalCard
          title={editingVideo ? "Editar vídeo" : "Adicionar novo vídeo"}
          description="Informe o título e o link do YouTube ou Shorts"
          icon={<Play className="h-4 w-4 text-[#1D4ED8]" />}
          action={
            <button
              type="button"
              onClick={() => setFActive((p) => !p)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors ${
                fActive
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                  : "bg-[#F5F6FA] text-[#4B5563] border-[#D8DCE6] hover:bg-[#ECEEF4]"
              }`}
            >
              {fActive ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
              <span>{fActive ? "Visível na Home" : "Oculto (Rascunho)"}</span>
            </button>
          }
        >
          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-5">
                {submitError && (
                  <div className="flex items-center gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <Input
                  label="Título do vídeo"
                  placeholder="Ex: Saiba tudo sobre a ASSEC em 1 minuto!"
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                  required
                />

                <div className="space-y-1.5">
                  <Input
                    label="URL do vídeo (YouTube ou Shorts)"
                    placeholder="Ex: https://www.youtube.com/shorts/VIDEO_ID"
                    value={fYoutubeUrl}
                    onChange={(e) => setFYoutubeUrl(e.target.value)}
                    required
                  />
                  <span className="text-xs text-[#6B7280] block">
                    Funciona com links do tipo `/shorts/`, `/watch?v=` ou `youtu.be/`.
                  </span>
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-[#F0F1F6]">
                  <button
                    type="button"
                    onClick={cancelForm}
                    className={PORTAL_SECONDARY_BTN}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={formLoading}
                    className={PORTAL_PRIMARY_BTN}
                  >
                    {formLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{editingVideo ? "Salvar alterações" : "Adicionar vídeo"}</span>
                  </button>
                </div>
              </div>

              {/* Preview Column */}
              <div className="lg:col-span-5 flex flex-col items-center p-5 bg-[#FAFBFD] border border-[#E6E8F0] rounded-xl">
                <span className="text-xs font-medium text-[#4B5563] mb-3 flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5" /> Prévia visual do player
                </span>

                {videoIdPreview ? (
                  <div className="w-full max-w-[220px] aspect-[9/16] rounded-2xl overflow-hidden border border-[#E6E8F0] bg-black relative">
                    <iframe
                      src={`https://www.youtube.com/embed/${videoIdPreview}`}
                      title={fTitle || "YouTube Shorts Preview"}
                      className="absolute inset-0 w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="w-full max-w-[220px] aspect-[9/16] rounded-2xl border border-dashed border-[#D8DCE6] bg-white flex flex-col items-center justify-center p-6 text-center text-[#6B7280]">
                    <Youtube className="h-9 w-9 text-[#D1D5DB] mb-2" />
                    <p className="text-xs">Insira uma URL do YouTube para carregar a prévia vertical</p>
                  </div>
                )}
              </div>
            </div>
          </form>
        </PortalCard>
      )}

      {/* SEARCH AND GRID OF VIDEOS */}
      <PortalCard
        title="Biblioteca de vídeos"
        description={`${filtered.length} ${filtered.length === 1 ? "vídeo cadastrado" : "vídeos cadastrados"}`}
      >
        <div className="pb-5 mb-5 border-b border-[#F0F1F6]">
          <div className="relative flex items-center max-w-md">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar vídeos por título ou URL..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>
        </div>

        {listLoading ? (
          <PortalTableSkeleton rows={4} cols={3} />
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center">
            <Youtube className="h-10 w-10 text-[#D1D5DB] mb-2.5" />
            <h3 className="font-semibold text-base text-[#111827]">Nenhum vídeo encontrado</h3>
            <p className="text-sm text-[#6B7280] mt-1">
              {searchQuery ? "Experimente alterar o termo de busca." : "Adicione seu primeiro vídeo para começar."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((video) => {
              const videoId = getYouTubeId(video.youtubeUrl);
              return (
                <div
                  key={video.id}
                  className={`bg-white border rounded-xl p-4 flex flex-col justify-between transition-colors ${
                    video.active ? "border-[#E6E8F0]" : "border-[#E6E8F0] opacity-75 bg-[#FAFBFD]"
                  }`}
                >
                  <div className="space-y-3">
                    {videoId ? (
                      <div className="relative aspect-video w-full rounded-lg overflow-hidden bg-black border border-[#E6E8F0]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`https://img.youtube.com/vi/${videoId}/hqdefault.jpg`}
                          alt={video.title}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                          <div className="h-9 w-9 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center">
                            <Play className="h-4 w-4 text-white fill-white ml-0.5" />
                          </div>
                        </div>
                        <span className="absolute bottom-2 right-2 text-[10px] font-medium px-2 py-0.5 bg-black/75 text-white rounded">
                          Shorts Preview
                        </span>
                      </div>
                    ) : (
                      <div className="aspect-video w-full rounded-lg bg-[#F5F6FA] flex items-center justify-center">
                        <AlertTriangle className="h-6 w-6 text-amber-500" />
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <StatusBadge
                          label={video.active ? "Home ativo" : "Rascunho"}
                          variant={video.active ? "success" : "neutral"}
                        />
                        <span className="text-[11px] text-[#6B7280]">
                          {new Date(video.createdAt).toLocaleDateString("pt-BR")}
                        </span>
                      </div>
                      <h3 className="font-semibold text-[#111827] text-sm line-clamp-2">{video.title}</h3>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#F0F1F6] pt-3 mt-4">
                    <a
                      href={video.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#1D4ED8] font-medium hover:underline inline-flex items-center gap-1"
                    >
                      <span>Ver no YouTube</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>

                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(video)}
                        className="h-8 w-8 inline-flex items-center justify-center text-[#4B5563] hover:text-[#111827] hover:bg-[#ECEEF4] rounded-lg transition-colors"
                        title="Editar vídeo"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(video.id)}
                        className="h-8 w-8 inline-flex items-center justify-center text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Excluir vídeo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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
