"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X, Plus, QrCode, MessageCircle, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlobalSearchModal } from "@/components/ui/GlobalSearchModal";
import { apiFetch } from "@/lib/api";

const navItems = [
  { label: "Início", href: "/" },
  { label: "Sobre", href: "/sobre" },
  { label: "Benefícios", href: "/beneficios" },
  { label: "Notícias", href: "/noticias" },
  { label: "Contato", href: "/contato" },
];

const Header = () => {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [isScrolled, setIsScrolled] = React.useState(false);
  const [user, setUser] = React.useState<{ name: string; role: string } | null>(null);

  const toggleButtonRef = React.useRef<HTMLButtonElement>(null);

  // Close mobile menu automatically on route change
  React.useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  // Escape key & body scroll lock when mobile menu is open
  React.useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        setTimeout(() => toggleButtonRef.current?.focus(), 50);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  React.useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    const checkSession = async () => {
      // Purge any legacy client-side PII cache
      try {
        localStorage.removeItem("user");
        localStorage.removeItem("token");
      } catch {
        // ignore storage errors
      }

      // The HttpOnly session cookie is invisible to JS, so we check whether the
      // non-HttpOnly CSRF cookie (`assec_csrf`, a random hex string with zero PII)
      // is present as a hint before calling `/auth/me`.
      const hasSessionHint =
        typeof document !== "undefined" &&
        document.cookie.split(";").some((c) => c.trim().startsWith("assec_csrf="));

      if (!hasSessionHint) {
        setUser(null);
        return;
      }

      try {
        const res = await apiFetch("/auth/me");
        if (res.ok) {
          const parsedUser = await res.json();
          setUser(parsedUser);
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      }
    };
    void checkSession();

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleLogout = async () => {
    await apiFetch("/auth/logout", { method: "POST" }).catch(() => null);
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    setUser(null);
    window.location.href = "/login";
  };

  const toggleMenu = () => setIsOpen((prev) => !prev);

  const isNavActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const whatsappUrl =
    "https://wa.me/5585999411411?text=" +
    encodeURIComponent("Olá! Gostaria de tirar dúvidas sobre a associação à ASSEC.");

  return (
    <>
      {/* Institutional top bar with PWA safe-area-top support */}
      <div className="bg-primary-light pt-[env(safe-area-inset-top)] text-center relative">
        <div className="py-1.5 sm:py-2 px-4">
          <span className="inline-block font-serif text-[11px] sm:text-xs md:text-sm text-slate-100 tracking-wide">
            Protegendo quem protege a nossa sociedade.
          </span>
        </div>
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-[#D4AF37]/30 to-transparent"
        />
      </div>

      {/* Backdrop overlay when mobile menu is open */}
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-sm lg:hidden transition-opacity duration-200"
        />
      )}

      <header
        role="banner"
        aria-label="Cabeçalho institucional"
        className={`sticky top-0 w-full z-50 transition-[padding,background-color,box-shadow,border-color] duration-200 ease-out-strong border-b ${
          isScrolled || isOpen
            ? "bg-[#071A2D]/95 backdrop-blur-md shadow-lg border-white/10 py-2"
            : "bg-gradient-to-r from-primary to-primary-light border-transparent py-2.5 sm:py-3"
        }`}
      >
        {/* Top Associate Indicator Bar */}
        {user && user.role === "USER" && (
          <div className="bg-slate-950 text-white text-[11px] sm:text-xs py-2 px-4 sm:px-8 flex justify-between items-center border-b border-slate-900 font-sans tracking-wide">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
              <span>
                Olá, <strong className="text-accent-light font-bold">{user.name}</strong>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/portal" className="text-accent hover:text-accent-light font-bold transition-colors">
                Área do Associado →
              </Link>
              <span className="text-slate-800">|</span>
              <button
                onClick={handleLogout}
                className="text-gray-400 hover:text-red-400 font-medium transition-colors focus:outline-none"
              >
                Sair
              </button>
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 min-w-0 gap-2 sm:gap-4">
            {/* Logo */}
            <Link
              href="/"
              className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 lg:flex-none lg:shrink-0 text-white focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none p-0.5 sm:p-1 rounded group"
            >
              <Image
                src="/logo-transparent.webp"
                alt="ASSEC Logo"
                width={56}
                height={56}
                className="h-9 sm:h-11 md:h-12 w-auto shrink-0 transition-transform duration-200 ease-out-strong [@media(hover:hover)]:group-hover:scale-105 drop-shadow-sm"
                priority
              />
              {/* Vertical Divider Art */}
              <div className="h-7 sm:h-9 w-[1.5px] bg-[#D4AF37]/50 self-center rounded-full shrink-0" />
              <div className="flex flex-col justify-center text-left min-w-0">
                <span className="font-serif font-extrabold text-base sm:text-xl leading-none tracking-wider text-white group-hover:text-accent transition-colors duration-300">
                  ASSEC
                </span>
                <span className="text-[8.5px] sm:text-[10.5px] lg:text-[9.5px] xl:text-[10px] font-sans font-bold uppercase tracking-wide lg:tracking-normal text-accent mt-0.5 block leading-tight line-clamp-2 lg:line-clamp-none lg:whitespace-nowrap">
                  Associação dos Servidores da Segurança do Ceará
                </span>
              </div>
            </Link>

            {/* Desktop Nav + CTA */}
            <div className="hidden lg:flex items-center gap-2.5 xl:gap-3.5 shrink-0">
              <nav role="navigation" aria-label="Menu de navegação" className="flex items-center space-x-0.5 xl:space-x-1">
                {navItems.map((item) => {
                  const isActive = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`relative px-2 xl:px-2.5 py-2 rounded-md text-[11px] xl:text-xs font-bold uppercase tracking-wider transition-colors duration-200 group focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                        isActive ? "text-accent" : "text-gray-300 hover:text-white"
                      }`}
                    >
                      <span className="truncate" title={item.label}>
                        {item.label}
                      </span>
                      <span
                        className={`absolute bottom-0 left-2 xl:left-2.5 right-2 xl:right-2.5 h-[2px] bg-accent rounded-full transform transition-transform duration-300 origin-left ${
                          isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                        }`}
                      />
                    </Link>
                  );
                })}
              </nav>

              {/* Separador vertical + Botão Busca Global */}
              <div className="h-6 w-[1px] bg-white/20" />

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Abrir busca global (Ctrl+K)"
                title="Buscar no portal (Ctrl+K)"
                className="inline-flex items-center gap-1.5 h-9 xl:h-10 px-2.5 xl:px-3 rounded-md bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-slate-200 hover:text-white text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Search className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">Buscar</span>
                <kbd className="hidden xl:inline-block rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-mono text-slate-300 border border-white/10">
                  Ctrl K
                </kbd>
              </button>

              {/* Desktop CTA */}
              <div className="flex items-center gap-2.5 xl:gap-3">
                {user ? (
                  <Link href={user.role === "ADMIN" ? "/dashboard" : "/portal"}>
                    <Button
                      variant="primary"
                      title="Minha Área"
                      className="h-10 bg-accent text-primary hover:bg-accent-light font-bold text-xs uppercase tracking-widest px-4 shadow hover:shadow-lg transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out-strong animate-none"
                    >
                      Minha Área
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link
                      href="/login"
                      title="Entrar"
                      className="inline-flex items-center justify-center h-10 rounded-md text-white hover:text-accent font-bold text-xs uppercase tracking-widest px-3.5 xl:px-4 bg-white/10 hover:bg-white/20 border border-white/10 transition-colors duration-200"
                    >
                      Entrar
                    </Link>
                    <Link href="/associe-se">
                      <Button
                        variant="primary"
                        title="Associe‑se"
                        className="h-10 bg-accent text-primary hover:bg-accent-light [@media(hover:hover)]:hover:scale-[1.02] font-bold text-xs uppercase tracking-widest px-3.5 xl:px-4 shadow-md hover:shadow-lg transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out-strong animate-none whitespace-nowrap"
                      >
                        <Plus className="mr-1 h-4 w-4" />
                        Associe‑se
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Mobile actions: Search + Menu (44x44px touch targets) */}
            <div className="flex lg:hidden items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setSearchOpen(true);
                }}
                aria-label="Abrir busca no portal"
                className="inline-flex items-center justify-center h-11 w-11 rounded-xl text-white bg-white/10 hover:bg-white/15 border border-white/15 hover:border-[#D4AF37]/40 focus:outline-none focus:ring-2 focus:ring-accent transition-[color,background-color,border-color,transform] duration-150 active:scale-95 shadow-sm"
              >
                <Search className="h-5 w-5 text-accent" aria-hidden="true" />
              </button>

              <button
                ref={toggleButtonRef}
                onClick={toggleMenu}
                type="button"
                className="inline-flex items-center justify-center h-11 w-11 rounded-xl text-white bg-white/10 hover:bg-white/15 border border-white/15 hover:border-[#D4AF37]/40 focus:outline-none focus:ring-2 focus:ring-accent transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out-strong active:scale-95 shadow-sm"
                aria-controls="mobile-menu"
                aria-expanded={isOpen}
              >
                <span className="sr-only">
                  {isOpen ? "Fechar menu principal" : "Abrir menu principal"}
                </span>
                {isOpen ? (
                  <X className="h-5 w-5 transform rotate-90 transition-transform duration-200 text-accent" />
                ) : (
                  <Menu className="h-5 w-5 transform rotate-0 transition-transform duration-200" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Hairline dourada sutil no rodapé do header quando rolado */}
        {isScrolled && !isOpen && (
          <div
            aria-hidden="true"
            className="h-px w-full bg-gradient-to-r from-transparent via-[#D4AF37]/45 to-transparent"
          />
        )}

        {/* Mobile / PWA Menu Drawer */}
        <div
          id="mobile-menu"
          aria-hidden={!isOpen}
          className={`lg:hidden overflow-hidden transition-[opacity,transform,max-height] duration-200 ease-out ${
            isOpen
              ? "opacity-100 translate-y-0 max-h-[calc(100dvh-4.5rem)]"
              : "opacity-0 -translate-y-2 max-h-0 pointer-events-none"
          }`}
        >
          <div className="px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-1 bg-[#071A2D]/[0.98] backdrop-blur-md border-t border-white/10 shadow-xl overflow-y-auto max-h-[calc(100dvh-5rem)]">
            {navItems.map((item) => {
              const isActive = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  tabIndex={isOpen ? 0 : -1}
                  onClick={() => setIsOpen(false)}
                  className={`flex items-center justify-between min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-bold uppercase tracking-widest transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
                    isActive
                      ? "text-accent bg-white/[0.08] border border-[#D4AF37]/25"
                      : "text-slate-200 hover:text-white hover:bg-white/[0.05]"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  )}
                </Link>
              );
            })}

            {/* Primary Mobile Actions */}
            <div className="pt-4 pb-2 flex flex-col gap-2.5 border-t border-white/10 mt-2">
              {user ? (
                <>
                  <Link
                    href={user.role === "ADMIN" ? "/dashboard" : "/portal"}
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center justify-center min-h-[44px] rounded-xl bg-accent text-primary hover:bg-accent-light font-bold text-xs uppercase tracking-widest shadow transition-colors"
                  >
                    Minha Área
                  </Link>
                  <button
                    type="button"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => {
                      setIsOpen(false);
                      handleLogout();
                    }}
                    className="flex items-center justify-center min-h-[44px] w-full rounded-xl border border-red-400/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-xs font-bold uppercase tracking-widest transition-colors"
                  >
                    Sair
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/login"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center justify-center min-h-[44px] rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-white text-xs font-bold uppercase tracking-widest transition-colors"
                  >
                    Entrar
                  </Link>
                  <Link
                    href="/associe-se"
                    tabIndex={isOpen ? 0 : -1}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-accent hover:bg-accent-light text-primary text-xs font-bold uppercase tracking-widest shadow transition-colors active:scale-[0.98]"
                  >
                    <Plus className="h-4 w-4 shrink-0" />
                    <span>Associe-se</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Quick Mobile/PWA Utilities */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
              <Link
                href="/validar-carteira"
                tabIndex={isOpen ? 0 : -1}
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-accent font-medium transition-colors"
              >
                <QrCode className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
                <span className="truncate">Validar Carteira</span>
              </Link>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={isOpen ? 0 : -1}
                onClick={() => setIsOpen(false)}
                className="flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-[#25D366] font-medium transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#25D366] shrink-0" aria-hidden="true" />
                <span className="truncate">WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </header>

      <GlobalSearchModal open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
};

export default Header;
