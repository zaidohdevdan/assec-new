"use client";

import * as React from "react";
import { useEditor, EditorContent, Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import LinkExtension from "@tiptap/extension-link";
import ImageExtension from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import { Table, TableRow, TableHeader, TableCell } from "@tiptap/extension-table";
import Youtube from "@tiptap/extension-youtube";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Eraser,
  Heading2,
  Heading3,
  Heading4,
  Highlighter,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Quote,
  Redo,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Type,
  UnderlineIcon,
  Undo,
  Unlink,
  Upload,
  Video,
  X,
} from "lucide-react";
import { compressImage } from "@/lib/image";

// ─── Constants ────────────────────────────────────────────────────────────────

type PopoverKind = "link" | "image" | "youtube" | "color" | "table" | null;

const TEXT_COLORS = [
  { label: "Padrão", value: "" },
  { label: "Azul ASSEC", value: "#071A2D" },
  { label: "Dourado", value: "#9A7B2C" },
  { label: "Cinza Editorial", value: "#475569" },
  { label: "Verde Destaque", value: "#1E7A46" },
  { label: "Vermelho Alerta", value: "#DC2626" },
] as const;

function normalizeYoutubeUrl(raw: string): string {
  const trimmed = raw.trim();
  const shortsMatch = trimmed.match(/youtube\.com\/shorts\/([A-Za-z0-9_-]+)/);
  if (shortsMatch) {
    return `https://www.youtube.com/watch?v=${shortsMatch[1]}`;
  }
  return trimmed;
}

// ─── Separator & Button ───────────────────────────────────────────────────────

function Sep() {
  return <div className="w-px h-5 bg-slate-200 mx-0.5 shrink-0" />;
}

function TBtn({
  onClick,
  title,
  active,
  disabled,
  children,
}: {
  onClick: () => void;
  title: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      className={`p-1.5 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-focus)] ${
        active
          ? "bg-primary text-white shadow-xs"
          : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
      } ${disabled ? "opacity-30 cursor-not-allowed" : ""}`}
    >
      {children}
    </button>
  );
}

// ─── Toolbar ──────────────────────────────────────────────────────────────────

function Toolbar({
  editor,
  isFullscreen,
  onToggleFullscreen,
  onInsertImageFile,
}: {
  editor: Editor;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onInsertImageFile: (file: File, altText?: string) => Promise<void>;
}) {
  const [activePopover, setActivePopover] = React.useState<PopoverKind>(null);
  const [linkUrl, setLinkUrl] = React.useState("https://");
  const [linkNewTab, setLinkNewTab] = React.useState(true);

  const [imageTab, setImageTab] = React.useState<"upload" | "url">("upload");
  const [imageUrl, setImageUrl] = React.useState("");
  const [imageAlt, setImageAlt] = React.useState("");
  const [imageBusy, setImageBusy] = React.useState(false);

  const [youtubeUrl, setYoutubeUrl] = React.useState("");
  const [popoverError, setPopoverError] = React.useState<string | null>(null);

  const imageFileInputRef = React.useRef<HTMLInputElement>(null);

  const togglePopover = (kind: PopoverKind) => {
    setPopoverError(null);
    if (activePopover === kind) {
      setActivePopover(null);
      return;
    }

    if (kind === "link") {
      const prevHref = (editor.getAttributes("link").href as string | undefined) ?? "";
      const prevTarget = editor.getAttributes("link").target as string | undefined;
      setLinkUrl(prevHref || "https://");
      setLinkNewTab(prevHref ? prevTarget === "_blank" : true);
    } else if (kind === "image") {
      setImageUrl("");
      setImageAlt("");
      setImageTab("upload");
    } else if (kind === "youtube") {
      setYoutubeUrl("");
    }

    setActivePopover(kind);
  };

  const applyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = linkUrl.trim();
    if (!cleaned || cleaned === "https://") {
      editor.chain().focus().unsetLink().run();
      setActivePopover(null);
      return;
    }
    const safeHref = /^(https?:\/\/|mailto:|tel:|\/)/i.test(cleaned)
      ? cleaned
      : `https://${cleaned}`;

    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({
        href: safeHref,
        ...(linkNewTab ? { target: "_blank", rel: "noopener noreferrer" } : { target: null, rel: null }),
      })
      .run();
    setActivePopover(null);
  };

  const applyImageUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = imageUrl.trim();
    if (!cleaned) {
      setPopoverError("Informe a URL da imagem.");
      return;
    }
    editor
      .chain()
      .focus()
      .setImage({ src: cleaned, alt: imageAlt.trim() || "" })
      .run();
    setActivePopover(null);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImageBusy(true);
    setPopoverError(null);
    try {
      await onInsertImageFile(file, imageAlt.trim());
      setActivePopover(null);
    } catch {
      setPopoverError("Não foi possível processar esta imagem.");
    } finally {
      setImageBusy(false);
    }
  };

  const applyYoutube = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeYoutubeUrl(youtubeUrl);
    if (!normalized) {
      setPopoverError("Cole um link válido do YouTube.");
      return;
    }
    const ok = editor.commands.setYoutubeVideo({ src: normalized });
    if (!ok) {
      setPopoverError("URL do YouTube não reconhecida. Ex.: https://www.youtube.com/watch?v=...");
      return;
    }
    setActivePopover(null);
  };

  const inTable = editor.isActive("table");
  const currentColor = (editor.getAttributes("textStyle").color as string | undefined) || "";

  return (
    <div className="bg-slate-50 border-b border-slate-200 sticky top-0 z-20">
      <div className="flex flex-wrap items-center gap-0.5 px-2.5 py-2">
        {/* Undo / Redo */}
        <TBtn
          onClick={() => editor.chain().focus().undo().run()}
          title="Desfazer (Ctrl+Z)"
          disabled={!editor.can().undo()}
        >
          <Undo className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().redo().run()}
          title="Refazer (Ctrl+Y)"
          disabled={!editor.can().redo()}
        >
          <Redo className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        {/* Inline formatting */}
        <TBtn
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Negrito (Ctrl+B)"
          active={editor.isActive("bold")}
        >
          <Bold className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Itálico (Ctrl+I)"
          active={editor.isActive("italic")}
        >
          <Italic className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="Sublinhado (Ctrl+U)"
          active={editor.isActive("underline")}
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleStrike().run()}
          title="Tachado"
          active={editor.isActive("strike")}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleHighlight().run()}
          title="Marca-texto"
          active={editor.isActive("highlight")}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => togglePopover("color")}
          title="Cor do texto"
          active={activePopover === "color" || !!currentColor}
        >
          <Palette className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleCode().run()}
          title="Código inline"
          active={editor.isActive("code")}
        >
          <Code className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        {/* Headings */}
        <TBtn
          onClick={() => editor.chain().focus().setParagraph().run()}
          title="Parágrafo"
          active={editor.isActive("paragraph")}
        >
          <Type className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          title="Título H2"
          active={editor.isActive("heading", { level: 2 })}
        >
          <Heading2 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          title="Subtítulo H3"
          active={editor.isActive("heading", { level: 3 })}
        >
          <Heading3 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
          title="Intertítulo H4"
          active={editor.isActive("heading", { level: 4 })}
        >
          <Heading4 className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        {/* Lists & Quote & Divider */}
        <TBtn
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="Lista com marcadores"
          active={editor.isActive("bulletList")}
        >
          <List className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title="Lista numerada"
          active={editor.isActive("orderedList")}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          title="Citação / Destaque"
          active={editor.isActive("blockquote")}
        >
          <Quote className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          title="Inserir linha divisória"
        >
          <Minus className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        {/* Alignment */}
        <TBtn
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          title="Alinhar à esquerda"
          active={editor.isActive({ textAlign: "left" })}
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          title="Centralizar"
          active={editor.isActive({ textAlign: "center" })}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          title="Alinhar à direita"
          active={editor.isActive({ textAlign: "right" })}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => editor.chain().focus().setTextAlign("justify").run()}
          title="Justificar texto"
          active={editor.isActive({ textAlign: "justify" })}
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        {/* Rich Media: Link, Image, YouTube, Table */}
        <TBtn
          onClick={() => togglePopover("link")}
          title="Inserir / editar link"
          active={activePopover === "link" || editor.isActive("link")}
        >
          <Link2 className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => togglePopover("image")}
          title="Inserir imagem (upload ou URL)"
          active={activePopover === "image"}
        >
          <ImageIcon className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => togglePopover("youtube")}
          title="Incorporar vídeo do YouTube"
          active={activePopover === "youtube" || editor.isActive("youtube")}
        >
          <Video className="h-3.5 w-3.5" />
        </TBtn>
        <TBtn
          onClick={() => togglePopover("table")}
          title="Tabela"
          active={activePopover === "table" || inTable}
        >
          <TableIcon className="h-3.5 w-3.5" />
        </TBtn>

        <Sep />

        {/* Clear formatting & Fullscreen */}
        <TBtn
          onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
          title="Limpar formatação"
        >
          <Eraser className="h-3.5 w-3.5" />
        </TBtn>

        <div className="ml-auto flex items-center">
          <TBtn
            onClick={onToggleFullscreen}
            title={isFullscreen ? "Sair da tela cheia (Esc)" : "Modo tela cheia"}
            active={isFullscreen}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </TBtn>
        </div>
      </div>

      {/* ── Contextual Inline Popovers ───────────────────────────────────────── */}
      {activePopover === "color" && (
        <div className="px-3 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-600">Cor do texto:</span>
            {TEXT_COLORS.map((c) => {
              const isSelected = c.value === currentColor;
              return (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => {
                    if (!c.value) {
                      editor.chain().focus().unsetColor().run();
                    } else {
                      editor.chain().focus().setColor(c.value).run();
                    }
                    setActivePopover(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                    style={{ backgroundColor: c.value || "#1F2937" }}
                  />
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setActivePopover(null)}
            className="text-slate-400 hover:text-slate-700 p-1"
            aria-label="Fechar painel de cor"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {activePopover === "link" && (
        <form
          onSubmit={applyLink}
          className="px-3 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center gap-2 text-xs"
        >
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://assecce.com.br/..."
            autoFocus
            className="flex-1 min-w-[200px] h-8 rounded border border-slate-300 px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
          />
          <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={linkNewTab}
              onChange={(e) => setLinkNewTab(e.target.checked)}
              className="rounded border-slate-300"
            />
            Nova aba
          </label>
          <button
            type="submit"
            className="bg-primary text-white font-semibold px-3 h-8 rounded hover:bg-primary-light transition-colors"
          >
            Aplicar
          </button>
          {editor.isActive("link") && (
            <button
              type="button"
              onClick={() => {
                editor.chain().focus().unsetLink().run();
                setActivePopover(null);
              }}
              className="inline-flex items-center gap-1 text-red-600 hover:bg-red-50 px-2.5 h-8 rounded border border-red-200 font-semibold"
            >
              <Unlink className="h-3 w-3" />
              Remover
            </button>
          )}
          <button
            type="button"
            onClick={() => setActivePopover(null)}
            className="text-slate-400 hover:text-slate-700 p-1"
            aria-label="Fechar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </form>
      )}

      {activePopover === "image" && (
        <div className="px-3 py-3 bg-white border-t border-slate-200 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => { setImageTab("upload"); setPopoverError(null); }}
                className={`px-2.5 py-1 rounded font-semibold border transition-colors ${
                  imageTab === "upload"
                    ? "bg-primary text-white border-primary"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Upload do arquivo
              </button>
              <button
                type="button"
                onClick={() => { setImageTab("url"); setPopoverError(null); }}
                className={`px-2.5 py-1 rounded font-semibold border transition-colors ${
                  imageTab === "url"
                    ? "bg-primary text-white border-primary"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Via URL
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActivePopover(null)}
              className="text-slate-400 hover:text-slate-700 p-1"
              aria-label="Fechar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <input
            type="text"
            value={imageAlt}
            onChange={(e) => setImageAlt(e.target.value)}
            placeholder="Descrição alternativa da imagem (opcional, recomendado para acessibilidade)"
            className="w-full h-8 rounded border border-slate-300 px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
          />

          {imageTab === "upload" ? (
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={imageFileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileSelected}
              />
              <button
                type="button"
                disabled={imageBusy}
                onClick={() => imageFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold px-3.5 h-8 rounded hover:bg-primary-light transition-colors disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {imageBusy ? "Processando..." : "Selecionar imagem (WebP automático)"}
              </button>
              <span className="text-slate-500">
                Dica: você também pode colar ou arrastar imagens direto no texto.
              </span>
            </div>
          ) : (
            <form onSubmit={applyImageUrl} className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://exemplo.com/foto.jpg"
                autoFocus
                className="flex-1 min-w-[200px] h-8 rounded border border-slate-300 px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
              />
              <button
                type="submit"
                className="bg-primary text-white font-semibold px-3.5 h-8 rounded hover:bg-primary-light transition-colors"
              >
                Inserir imagem
              </button>
            </form>
          )}

          {popoverError && <p className="text-red-600 font-medium">{popoverError}</p>}
        </div>
      )}

      {activePopover === "youtube" && (
        <form
          onSubmit={applyYoutube}
          className="px-3 py-2.5 bg-white border-t border-slate-200 space-y-1.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="Cole a URL do YouTube (vídeo ou Shorts)"
              autoFocus
              className="flex-1 min-w-[220px] h-8 rounded border border-slate-300 px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--border-focus)]"
            />
            <button
              type="submit"
              className="bg-primary text-white font-semibold px-3.5 h-8 rounded hover:bg-primary-light transition-colors"
            >
              Incorporar vídeo
            </button>
            <button
              type="button"
              onClick={() => setActivePopover(null)}
              className="text-slate-400 hover:text-slate-700 p-1"
              aria-label="Fechar"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {popoverError && <p className="text-red-600 font-medium">{popoverError}</p>}
        </form>
      )}

      {activePopover === "table" && (
        <div className="px-3 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                  .run();
                setActivePopover(null);
              }}
              className="bg-primary text-white font-semibold px-2.5 py-1 rounded hover:bg-primary-light transition-colors"
            >
              + Inserir tabela 3×3
            </button>

            {inTable && (
              <>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().addRowAfter().run()}
                  className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  + Linha
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().addColumnAfter().run()}
                  className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  + Coluna
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteRow().run()}
                  className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  - Linha
                </button>
                <button
                  type="button"
                  onClick={() => editor.chain().focus().deleteColumn().run()}
                  className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                >
                  - Coluna
                </button>
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().deleteTable().run();
                    setActivePopover(null);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 bg-red-50 text-red-700 font-medium hover:bg-red-100"
                >
                  <Trash2 className="h-3 w-3" />
                  Excluir tabela
                </button>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActivePopover(null)}
            className="text-slate-400 hover:text-slate-700 p-1"
            aria-label="Fechar"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

// ─── RichTextEditor ───────────────────────────────────────────────────────────

interface RichTextEditorProps {
  /** Current HTML string value */
  value: string;
  /** Called whenever the content changes */
  onChange: (html: string) => void;
  /** Minimum editor height in px (default: 260) */
  minHeight?: number;
  /** Custom placeholder copy */
  placeholder?: string;
}

export function RichTextEditor({
  value,
  onChange,
  minHeight = 260,
  placeholder = "Escreva o conteúdo completo do comunicado aqui...",
}: RichTextEditorProps) {
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [stats, setStats] = React.useState({ words: 0, chars: 0, readingMin: 1 });

  const computeStats = React.useCallback((ed: Editor) => {
    const plain = ed.getText().trim();
    const chars = plain.length;
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const readingMin = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
    setStats({ words, chars, readingMin });
  }, []);

  const editorRef = React.useRef<Editor | null>(null);

  const insertCompressedImage = React.useCallback(async (file: File, altText = "") => {
    const base64 = await compressImage(file, {
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.82,
      format: "image/webp",
    });
    editorRef.current?.chain().focus().setImage({ src: base64, alt: altText }).run();
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
      }),
      Underline,
      Highlight.configure({ multicolor: false }),
      TextStyle,
      Color,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      LinkExtension.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: "noopener noreferrer",
          target: "_blank",
          class: "text-accent-dark underline hover:text-accent",
        },
      }),
      ImageExtension.configure({
        allowBase64: true,
        HTMLAttributes: {
          class: "max-w-full rounded-lg my-4 mx-auto block",
        },
      }),
      Table.configure({
        resizable: false,
        HTMLAttributes: {
          class: "w-full border-collapse my-4 text-sm",
        },
      }),
      TableRow,
      TableHeader,
      TableCell,
      Youtube.configure({
        nocookie: false,
        modestBranding: true,
        HTMLAttributes: {
          class: "w-full aspect-video rounded-lg my-4",
        },
      }),
      Placeholder.configure({
        placeholder,
        emptyEditorClass:
          "before:content-[attr(data-placeholder)] before:text-slate-400 before:float-left before:pointer-events-none before:h-0",
      }),
    ],
    content: value || "",
    onCreate({ editor: created }) {
      editorRef.current = created;
      computeStats(created);
    },
    onUpdate({ editor: updated }) {
      computeStats(updated);
      onChange(updated.getHTML());
    },
    editorProps: {
      attributes: {
        class: [
          "tiptap-editor",
          "outline-none",
          "min-h-[inherit]",
          "px-5 py-4",
          "text-sm text-[var(--text-primary)]",
          "leading-relaxed",
          "prose prose-sm max-w-none",
          "prose-headings:font-serif prose-headings:text-[var(--color-primary)]",
          "prose-a:text-[var(--color-accent-dark)] prose-a:underline",
          "prose-blockquote:border-l-4 prose-blockquote:border-[var(--color-accent)] prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-[var(--text-secondary)]",
          "prose-code:bg-slate-100 prose-code:px-1 prose-code:rounded prose-code:text-[var(--text-primary)]",
          "prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:rounded-lg prose-pre:overflow-x-auto",
          "prose-img:rounded-lg prose-img:max-w-full",
          "prose-li:my-0.5",
        ].join(" "),
      },
      handlePaste(_view, event) {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void insertCompressedImage(file).catch((err) =>
                console.error("Erro ao colar imagem no editor:", err)
              );
              return true;
            }
          }
        }
        return false;
      },
      handleDrop(_view, event) {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const imageFile = Array.from(files).find((f) => f.type.startsWith("image/"));
        if (!imageFile) return false;
        event.preventDefault();
        void insertCompressedImage(imageFile).catch((err) =>
          console.error("Erro ao soltar imagem no editor:", err)
        );
        return true;
      },
    },
    immediatelyRender: false,
  });

  // Sync external value changes (e.g. loading existing notice/benefit or clearing form)
  const prevValue = React.useRef(value);
  React.useEffect(() => {
    if (!editor) return;
    if (value === prevValue.current) return;
    prevValue.current = value;
    if (!editor.isFocused) {
      editor.commands.setContent(value || "", { emitUpdate: false });
      computeStats(editor);
    }
  }, [editor, value, computeStats]);

  // Escape exits fullscreen mode
  React.useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen]);

  if (!editor) return null;

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-50 flex flex-col bg-white"
          : "border border-slate-200 rounded-md overflow-hidden shadow-xs focus-within:ring-2 focus-within:ring-[var(--border-focus)] bg-white"
      }
    >
      <Toolbar
        editor={editor}
        isFullscreen={isFullscreen}
        onToggleFullscreen={() => setIsFullscreen((p) => !p)}
        onInsertImageFile={insertCompressedImage}
      />

      {/* Quick Selection Bubble Menu */}
      <BubbleMenu
        editor={editor}
        shouldShow={({ editor: ed }) =>
          !ed.state.selection.empty &&
          !ed.isActive("image") &&
          !ed.isActive("youtube")
        }
        className="flex items-center gap-0.5 rounded-lg bg-[#071A2D] text-white px-1.5 py-1 shadow-xl border border-white/15"
      >
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleBold().run();
          }}
          className={`p-1.5 rounded text-xs transition-colors ${
            editor.isActive("bold") ? "bg-[#D4AF37] text-[#071A2D]" : "hover:bg-white/15"
          }`}
          title="Negrito"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleItalic().run();
          }}
          className={`p-1.5 rounded text-xs transition-colors ${
            editor.isActive("italic") ? "bg-[#D4AF37] text-[#071A2D]" : "hover:bg-white/15"
          }`}
          title="Itálico"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleUnderline().run();
          }}
          className={`p-1.5 rounded text-xs transition-colors ${
            editor.isActive("underline") ? "bg-[#D4AF37] text-[#071A2D]" : "hover:bg-white/15"
          }`}
          title="Sublinhado"
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleHighlight().run();
          }}
          className={`p-1.5 rounded text-xs transition-colors ${
            editor.isActive("highlight") ? "bg-[#D4AF37] text-[#071A2D]" : "hover:bg-white/15"
          }`}
          title="Marca-texto"
        >
          <Highlighter className="h-3.5 w-3.5" />
        </button>
      </BubbleMenu>

      <div className={isFullscreen ? "flex-1 overflow-y-auto max-w-4xl w-full mx-auto py-4" : ""}>
        <EditorContent
          editor={editor}
          style={{ minHeight: isFullscreen ? "70vh" : minHeight }}
          className="tiptap-content"
        />
      </div>

      {/* Footer status bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
        <div className="flex items-center gap-3">
          <span>
            <strong className="text-slate-700">{stats.words}</strong>{" "}
            {stats.words === 1 ? "palavra" : "palavras"}
          </span>
          <span>•</span>
          <span>
            <strong className="text-slate-700">{stats.chars}</strong> caracteres
          </span>
          {stats.readingMin > 0 && (
            <>
              <span>•</span>
              <span>~{stats.readingMin} min de leitura</span>
            </>
          )}
        </div>
        <span className="hidden sm:inline text-slate-400">
          Arraste ou cole imagens direto no texto • Selecione texto para barra rápida
        </span>
      </div>
    </div>
  );
}
