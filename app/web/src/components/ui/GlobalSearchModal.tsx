"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  HeartHandshake,
  Loader2,
  Newspaper,
  Search,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

interface SearchPageItem {
  title: string;
  description: string;
  href: string;
  category: string;
}

interface SearchBenefitItem {
  id: string;
  title: string;
  description: string;
  tag: string;
  location: string | null;
}

interface SearchNoticeItem {
  id: string;
  title: string;
  summary: string | null;
  type: string;
  createdAt: string;
}

interface SearchResponse {
  query: string;
  pages: SearchPageItem[];
  benefits: SearchBenefitItem[];
  notices: SearchNoticeItem[];
  total: number;
}

interface SelectableResult {
  key: string;
  href: string;
  title: string;
  subtitle: string;
  badge: string;
  group: "pages" | "benefits" | "notices";
}

const QUICK_SHORTCUTS: SelectableResult[] = [
  {
    key: "shortcut-associe",
    href: "/associe-se",
    title: "Associe-se Online",
    subtitle: "Faça sua pré-associação em 1 minuto",
    badge: "Filiação",
    group: "pages",
  },
  {
    key: "shortcut-beneficios",
    href: "/beneficios",
    title: "Benefícios e Convênios",
    subtitle: "Saúde, lazer, educação e descontos",
    badge: "Vantagens",
    group: "pages",
  },
  {
    key: "shortcut-noticias",
    href: "/noticias",
    title: "Notícias e Avisos",
    subtitle: "Boletins oficiais e comunicados da ASSEC",
    badge: "Informativo",
    group: "pages",
  },
  {
    key: "shortcut-carteira",
    href: "/validar-carteira",
    title: "Validar Carteira Digital",
    subtitle: "Consulte a autenticidade via QR Code",
    badge: "Serviço",
    group: "pages",
  },
  {
    key: "shortcut-juridico",
    href: "/#assessoria-juridica",
    title: "Plantão Jurídico 24h",
    subtitle: "Suporte administrativo e criminal imediato",
    badge: "Serviço",
    group: "pages",
  },
  {
    key: "shortcut-login",
    href: "/login",
    title: "Área do Associado / Login",
    subtitle: "Acesse carteira funcional e agendamentos",
    badge: "Portal",
    group: "pages",
  },
];

interface GlobalSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function GlobalSearchModal({
  open,
  onOpenChange,
}: GlobalSearchModalProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResponse | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Global keyboard shortcut: Ctrl+K or Cmd+K
  React.useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [open, onOpenChange]);

  // Reset transient state when closing
  React.useEffect(() => {
    if (!open) {
      setQuery("");
      setResults(null);
      setLoading(false);
      setSelectedIndex(0);
    } else {
      const timer = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Debounced search against GET /search
  React.useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setLoading(false);
      setSelectedIndex(0);
      return;
    }

    const controller = new AbortController();
    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(
          `/search?q=${encodeURIComponent(trimmed)}&limit=5`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data: SearchResponse = await res.json();
          setResults(data);
          setSelectedIndex(0);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          console.error("Erro na busca global:", err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const flattenedItems = React.useMemo<SelectableResult[]>(() => {
    if (query.trim().length < 2) {
      return QUICK_SHORTCUTS;
    }
    if (!results) return [];

    const items: SelectableResult[] = [];
    for (const p of results.pages) {
      items.push({
        key: `page-${p.href}`,
        href: p.href,
        title: p.title,
        subtitle: p.description,
        badge: p.category,
        group: "pages",
      });
    }
    for (const b of results.benefits) {
      items.push({
        key: `benefit-${b.id}`,
        href: `/beneficios/${b.id}`,
        title: b.title,
        subtitle: b.location ? `${b.location} — ${b.description}` : b.description,
        badge: b.tag,
        group: "benefits",
      });
    }
    for (const n of results.notices) {
      items.push({
        key: `notice-${n.id}`,
        href: `/noticias/${n.id}`,
        title: n.title,
        subtitle:
          n.summary ||
          new Date(n.createdAt).toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          }),
        badge: n.type,
        group: "notices",
      });
    }
    return items;
  }, [query, results]);

  const navigateTo = React.useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flattenedItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flattenedItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(
        (prev) => (prev - 1 + flattenedItems.length) % flattenedItems.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const active = flattenedItems[selectedIndex];
      if (active) navigateTo(active.href);
    }
  };

  const renderGroup = (
    group: "pages" | "benefits" | "notices",
    label: string,
    Icon: React.ComponentType<{ className?: string }>
  ) => {
    const groupItems = flattenedItems
      .map((item, globalIndex) => ({ item, globalIndex }))
      .filter(({ item }) => item.group === group);

    if (groupItems.length === 0) return null;

    return (
      <div className="mb-3 last:mb-0">
        <div className="px-3 py-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <Icon className="h-3.5 w-3.5 text-[#9A7B2C]" aria-hidden="true" />
          <span>{label}</span>
        </div>
        <div className="space-y-1">
          {groupItems.map(({ item, globalIndex }) => {
            const isSelected = globalIndex === selectedIndex;
            return (
              <button
                key={item.key}
                type="button"
                onMouseEnter={() => setSelectedIndex(globalIndex)}
                onClick={() => navigateTo(item.href)}
                className={`w-full min-h-[44px] text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition-colors ${
                  isSelected
                    ? "bg-[#071A2D] text-white"
                    : "text-slate-800 hover:bg-slate-100"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm truncate">
                      {item.title}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 ${
                        isSelected
                          ? "bg-[#D4AF37]/20 text-[#D4AF37]"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <p
                    className={`text-xs truncate mt-0.5 ${
                      isSelected ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    {item.subtitle}
                  </p>
                </div>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 ${
                    isSelected ? "text-[#D4AF37]" : "text-slate-400"
                  }`}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const trimmed = query.trim();
  const hasSearched = trimmed.length >= 2;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby="global-search-description"
          className="fixed left-1/2 top-[6vh] sm:top-[12vh] -translate-x-1/2 z-[75] w-[94vw] max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85dvh] font-sans focus:outline-none"
        >
          <Dialog.Title className="sr-only">
            Busca global no Portal ASSEC
          </Dialog.Title>
          <p id="global-search-description" className="sr-only">
            Pesquise por páginas, benefícios, convênios e notícias do portal.
          </p>

          {/* Search Input Header */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            {loading ? (
              <Loader2 className="h-5 w-5 text-[#9A7B2C] animate-spin shrink-0" />
            ) : (
              <Search className="h-5 w-5 text-slate-500 shrink-0" />
            )}
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Buscar benefícios, notícias, carteira digital..."
              className="flex-1 bg-transparent text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none"
              aria-label="Campo de busca global"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 rounded"
              >
                Limpar
              </button>
            )}
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Fechar busca"
                className="h-10 w-10 rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Results Area */}
          <div className="p-3 overflow-y-auto flex-1">
            {!hasSearched ? (
              renderGroup("pages", "Acesso Rápido", Compass)
            ) : loading && !results ? (
              <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#9A7B2C]" />
                <span>Pesquisando em benefícios, notícias e páginas...</span>
              </div>
            ) : results && results.total === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  Nenhum resultado encontrado para &ldquo;{trimmed}&rdquo;
                </p>
                <p className="text-xs text-slate-500">
                  Tente buscar por palavras mais curtas como &ldquo;saúde&rdquo;, &ldquo;lazer&rdquo;, &ldquo;jurídico&rdquo; ou &ldquo;carteira&rdquo;.
                </p>
              </div>
            ) : (
              <>
                {renderGroup("pages", "Páginas e Serviços", Compass)}
                {renderGroup("benefits", "Benefícios e Convênios", HeartHandshake)}
                {renderGroup("notices", "Notícias e Avisos", Newspaper)}
              </>
            )}
          </div>

          {/* Footer Hints */}
          <div className="hidden sm:flex items-center justify-between px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
            <div className="flex items-center gap-4">
              <span>
                <kbd className="bg-white border border-slate-300 rounded px-1.5 py-0.5 font-mono text-[10px]">
                  ↑↓
                </kbd>{" "}
                navegar
              </span>
              <span>
                <kbd className="bg-white border border-slate-300 rounded px-1.5 py-0.5 font-mono text-[10px]">
                  Enter
                </kbd>{" "}
                abrir
              </span>
              <span>
                <kbd className="bg-white border border-slate-300 rounded px-1.5 py-0.5 font-mono text-[10px]">
                  Esc
                </kbd>{" "}
                fechar
              </span>
            </div>
            <span>Atalho: Ctrl + K</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
