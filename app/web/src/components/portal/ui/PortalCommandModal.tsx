"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";

export interface PortalNavCommandItem {
  label: string;
  href: string;
  group: string;
  keywords?: string[];
  icon: React.ComponentType<{ className?: string }>;
}

export interface PortalCommandModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Role-filtered portal routes available to the signed-in user. */
  items: PortalNavCommandItem[];
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Quick navigation command modal (`Ctrl+K` / `Cmd+K`) scoped strictly to the user's permitted routes.
 */
export function PortalCommandModal({
  open,
  onOpenChange,
  items,
}: PortalCommandModalProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const filteredItems = React.useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) return items;
    return items.filter((item) => {
      const haystack = normalizeSearchText(
        [item.label, item.group, item.href, ...(item.keywords ?? [])].join(" ")
      );
      return haystack.includes(q);
    });
  }, [items, query]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(timer);
    }
  }, [open]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const navigateTo = React.useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!filteredItems.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + filteredItems.length) % filteredItems.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredItems[activeIndex];
      if (target) {
        navigateTo(target.href);
      }
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#071A2D]/40 backdrop-blur-[2px] animate-in fade-in duration-150" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[14%] z-50 w-[92vw] max-w-lg -translate-x-1/2 rounded-xl bg-white border border-[#E6E8F0] shadow-xl overflow-hidden focus:outline-none animate-in fade-in zoom-in-95 duration-150"
        >
          <Dialog.Title className="sr-only">
            Busca rápida do portal
          </Dialog.Title>

          <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#F0F1F6]">
            <Search className="h-4 w-4 text-[#6B7280] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ir para página ou funcionalidade do portal..."
              className="flex-1 text-sm text-[#111827] placeholder:text-[#9CA3AF] bg-transparent border-0 focus:outline-none focus:ring-0"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-xs text-[#6B7280] hover:text-[#111827] px-1.5 py-0.5 rounded"
              >
                Limpar
              </button>
            )}
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Fechar busca"
                className="p-1 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {filteredItems.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280]">
                Nenhuma página encontrada para &ldquo;{query}&rdquo;.
              </div>
            ) : (
              <div className="space-y-1">
                {filteredItems.map((item, idx) => {
                  const Icon = item.icon;
                  const isHighlighted = idx === activeIndex;
                  return (
                    <button
                      key={`${item.href}-${item.label}`}
                      type="button"
                      onClick={() => navigateTo(item.href)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                        isHighlighted
                          ? "bg-[#EFF4FF] text-[#1D4ED8]"
                          : "text-[#374151] hover:bg-[#F5F6FA]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-8 w-8 rounded-lg flex items-center justify-center border shrink-0 ${
                            isHighlighted
                              ? "bg-white border-[#BFDBFE] text-[#1D4ED8]"
                              : "bg-[#F5F6FA] border-[#E6E8F0] text-[#4B5563]"
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-medium truncate">
                            {item.label}
                          </span>
                          <span className="block text-[11px] text-[#6B7280] truncate">
                            {item.group}
                          </span>
                        </div>
                      </div>
                      <ArrowRight
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isHighlighted ? "text-[#1D4ED8]" : "text-[#9CA3AF]"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="px-4 py-2 bg-[#FAFBFD] border-t border-[#F0F1F6] flex items-center justify-between text-[11px] text-[#6B7280]">
            <span>Use ↑ ↓ para navegar e Enter para abrir</span>
            <span className="font-mono">Esc para fechar</span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
