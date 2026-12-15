"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  CreditCard,
  User,
  Users,
  HeartHandshake,
  ShieldCheck,
  LogOut,
  ArrowLeft,
  Loader2,
  Menu,
  X,
  Bell,
  Check,
  Shield,
  Terminal,
  FileText,
  Landmark,
  Heart,
  Video,
  Megaphone,
  TrendingUp,
  Mail,
  Search,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { User as UserType, Notification } from "@/lib/types";
import { PortalUserContext } from "./PortalUserContext";
import {
  PortalCommandModal,
  PortalNavCommandItem,
} from "@/components/portal/ui";

let lastAuthCheck = 0;
const AUTH_CHECK_COOLDOWN = 15000;
const SIDEBAR_COLLAPSE_STORAGE_KEY = "assec_portal_sidebar_collapsed";

type IconComponent = React.ComponentType<{ className?: string }>;

interface NavLinkItem {
  kind: "link";
  label: string;
  href: string;
  icon: IconComponent;
  keywords?: string[];
}

interface NavGroupItem {
  kind: "group";
  id: string;
  label: string;
  icon: IconComponent;
  defaultOpen?: boolean;
  children: Array<{
    label: string;
    href: string;
    icon: IconComponent;
    keywords?: string[];
  }>;
}

type NavSection = NavLinkItem | NavGroupItem;

function getRolePortalLabel(role: string): string {
  switch (role) {
    case "ADMIN":
      return "Portal do Admin";
    case "PRESIDENT":
      return "Painel da Diretoria";
    case "CONTABILIDADE":
      return "Gestão Contábil";
    case "EDITOR":
      return "Editoria / Imprensa";
    case "PROFESSIONAL":
      return "Portal do Profissional";
    default:
      return "Portal do Associado";
  }
}

function getRoleSubtitle(role: string, specialty: string | null): string {
  switch (role) {
    case "ADMIN":
      return "Administrador";
    case "PRESIDENT":
      return "Presidente";
    case "CONTABILIDADE":
      return "Contabilidade";
    case "EDITOR":
      return "Editor de Conteúdo";
    case "PROFESSIONAL":
      return `Profissional${specialty ? ` (${specialty})` : ""}`;
    default:
      return "Associado Ativo";
  }
}

function getNavSectionsForRole(role: string): NavSection[] {
  if (role === "ADMIN") {
    return [
      { kind: "link", label: "Visão Geral", href: "/portal", icon: LayoutDashboard, keywords: ["inicio", "home", "resumo"] },
      { kind: "link", label: "Métricas de Visitas", href: "/dashboard", icon: TrendingUp, keywords: ["analytics", "visitas", "funil"] },
      { kind: "link", label: "Propostas & Contatos", href: "/portal/propostas", icon: Mail, keywords: ["mensagens", "leads"] },
      {
        kind: "group",
        id: "gestao",
        label: "Gestão",
        icon: Users,
        defaultOpen: true,
        children: [
          { label: "Gerenciar Usuários", href: "/portal/usuarios", icon: Users, keywords: ["associados", "membros", "cadastros"] },
          { label: "Aprovar Dependentes", href: "/portal/dependentes/aprovacao", icon: ShieldCheck, keywords: ["aprovacao", "familiares"] },
          { label: "Fluxo Financeiro", href: "/portal/financas", icon: Landmark, keywords: ["caixa", "receitas", "despesas"] },
          { label: "Relatório de Demandas", href: "/portal/demandas", icon: FileText, keywords: ["atendimentos", "agendamentos"] },
          { label: "Campanhas", href: "/campanhas", icon: Megaphone, keywords: ["cadastros", "links"] },
        ],
      },
      {
        kind: "group",
        id: "meu-espaco",
        label: "Meu Espaço",
        icon: User,
        defaultOpen: false,
        children: [
          { label: "Carteira Virtual", href: "/portal/carteira", icon: CreditCard, keywords: ["funcional", "qr"] },
          { label: "Meus Dependentes", href: "/portal/dependentes", icon: HeartHandshake },
          { label: "Meu Perfil", href: "/portal/perfil", icon: User, keywords: ["senha", "2fa", "push"] },
        ],
      },
      {
        kind: "group",
        id: "sistema",
        label: "Sistema",
        icon: Terminal,
        defaultOpen: false,
        children: [
          { label: "Terminal Root", href: "/portal/terminal", icon: Terminal, keywords: ["diagnostico", "rede"] },
        ],
      },
    ];
  }

  if (role === "PRESIDENT") {
    return [
      { kind: "link", label: "Visão Geral", href: "/portal", icon: LayoutDashboard },
      { kind: "link", label: "Métricas de Visitas", href: "/dashboard", icon: TrendingUp },
      { kind: "link", label: "Propostas & Contatos", href: "/portal/propostas", icon: Mail },
      {
        kind: "group",
        id: "gestao",
        label: "Gestão",
        icon: Users,
        defaultOpen: true,
        children: [
          { label: "Aprovar Dependentes", href: "/portal/dependentes/aprovacao", icon: ShieldCheck },
          { label: "Fluxo Financeiro", href: "/portal/financas", icon: Landmark },
          { label: "Relatório de Demandas", href: "/portal/demandas", icon: FileText },
          { label: "Campanhas", href: "/campanhas", icon: Megaphone },
        ],
      },
      {
        kind: "group",
        id: "conteudo",
        label: "Conteúdo",
        icon: FileText,
        defaultOpen: false,
        children: [
          { label: "Notícias & Avisos", href: "/portal/noticias", icon: FileText },
          { label: "Convênios & Benefícios", href: "/portal/beneficios", icon: Heart },
        ],
      },
      {
        kind: "group",
        id: "meu-espaco",
        label: "Meu Espaço",
        icon: User,
        defaultOpen: false,
        children: [
          { label: "Carteira Virtual", href: "/portal/carteira", icon: CreditCard },
          { label: "Meus Dependentes", href: "/portal/dependentes", icon: HeartHandshake },
          { label: "Meu Perfil", href: "/portal/perfil", icon: User },
        ],
      },
    ];
  }

  if (role === "CONTABILIDADE") {
    return [
      { kind: "link", label: "Visão Geral", href: "/portal", icon: LayoutDashboard },
      { kind: "link", label: "Fluxo Financeiro", href: "/portal/financas", icon: Landmark },
      { kind: "link", label: "Campanhas", href: "/campanhas", icon: Megaphone },
      {
        kind: "group",
        id: "meu-espaco",
        label: "Meu Espaço",
        icon: User,
        defaultOpen: true,
        children: [
          { label: "Carteira Virtual", href: "/portal/carteira", icon: CreditCard },
          { label: "Meus Dependentes", href: "/portal/dependentes", icon: HeartHandshake },
          { label: "Meu Perfil", href: "/portal/perfil", icon: User },
        ],
      },
    ];
  }

  if (role === "EDITOR") {
    return [
      { kind: "link", label: "Visão Geral", href: "/portal", icon: LayoutDashboard },
      { kind: "link", label: "Painel Administrativo", href: "/dashboard", icon: Shield },
      {
        kind: "group",
        id: "editorial",
        label: "Editorial",
        icon: FileText,
        defaultOpen: true,
        children: [
          { label: "Avisos/Notícias", href: "/dashboard/notices", icon: FileText },
          { label: "Gerenciar Benefícios", href: "/dashboard/benefits", icon: Heart },
          { label: "Vídeos (Shorts)", href: "/dashboard/videos", icon: Video },
          { label: "Aprovar Dependentes", href: "/portal/dependentes/aprovacao", icon: ShieldCheck },
        ],
      },
      {
        kind: "group",
        id: "meu-espaco",
        label: "Meu Espaço",
        icon: User,
        defaultOpen: false,
        children: [
          { label: "Carteira Virtual", href: "/portal/carteira", icon: CreditCard },
          { label: "Meus Dependentes", href: "/portal/dependentes", icon: HeartHandshake },
          { label: "Meu Perfil", href: "/portal/perfil", icon: User },
        ],
      },
    ];
  }

  if (role === "PROFESSIONAL") {
    return [
      { kind: "link", label: "Visão Geral", href: "/portal", icon: LayoutDashboard },
      { kind: "link", label: "Minha Agenda", href: "/portal/agenda", icon: Calendar },
      {
        kind: "group",
        id: "meu-espaco",
        label: "Meu Espaço",
        icon: User,
        defaultOpen: true,
        children: [
          { label: "Carteira Virtual", href: "/portal/carteira", icon: CreditCard },
          { label: "Meus Dependentes", href: "/portal/dependentes", icon: HeartHandshake },
          { label: "Meu Perfil", href: "/portal/perfil", icon: User },
        ],
      },
    ];
  }

  return [
    { kind: "link", label: "Visão Geral", href: "/portal", icon: LayoutDashboard },
    { kind: "link", label: "Carteira Virtual", href: "/portal/carteira", icon: CreditCard },
    { kind: "link", label: "Meus Agendamentos", href: "/portal/agendamentos", icon: Calendar },
    { kind: "link", label: "Meus Dependentes", href: "/portal/dependentes", icon: HeartHandshake },
    {
      kind: "group",
      id: "portal-beneficios",
      label: "Portal & Benefícios",
      icon: Heart,
      defaultOpen: true,
      children: [
        { label: "Convênios & Benefícios", href: "/portal/beneficios", icon: Heart },
        { label: "Notícias & Avisos", href: "/portal/noticias", icon: FileText },
        { label: "Meu Perfil", href: "/portal/perfil", icon: User },
      ],
    },
  ];
}

function isRouteActive(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/portal" || href === "/dashboard" || href === "/portal/dependentes") {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface PortalClientLayoutProps {
  children: React.ReactNode;
  initialUser?: UserType;
  initialAuthorized?: boolean;
}

export default function PortalClientLayout({
  children,
  initialUser,
  initialAuthorized = false,
}: PortalClientLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = React.useState(initialAuthorized);
  const [currentUser, setCurrentUser] = React.useState<UserType | null>(
    initialUser ?? null
  );
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);

  const userName = currentUser?.displayName || currentUser?.name || "";
  const userPhoto = currentUser?.avatarUrl || null;
  const userRole = currentUser?.role || "USER";
  const userSpecialty = currentUser?.specialty || null;

  const navSections = React.useMemo(
    () => getNavSectionsForRole(userRole),
    [userRole]
  );

  const [openGroups, setOpenGroups] = React.useState<Record<string, boolean>>(
    () => {
      const defaults: Record<string, boolean> = {};
      for (const sec of getNavSectionsForRole(initialUser?.role || "USER")) {
        if (sec.kind === "group") {
          defaults[sec.id] = Boolean(sec.defaultOpen);
        }
      }
      return defaults;
    }
  );

  // Ensure group defaults and active group are open on role/pathname changes
  React.useEffect(() => {
    setOpenGroups((prev) => {
      const next = { ...prev };
      for (const sec of navSections) {
        if (sec.kind === "group") {
          if (next[sec.id] === undefined) {
            next[sec.id] = Boolean(sec.defaultOpen);
          }
          if (sec.children.some((c) => isRouteActive(pathname, c.href))) {
            next[sec.id] = true;
          }
        }
      }
      return next;
    });
  }, [navSections, pathname]);

  const commandItems = React.useMemo<PortalNavCommandItem[]>(() => {
    const items: PortalNavCommandItem[] = [];
    for (const sec of navSections) {
      if (sec.kind === "link") {
        items.push({
          label: sec.label,
          href: sec.href,
          group: "Principal",
          keywords: sec.keywords,
          icon: sec.icon,
        });
      } else {
        for (const child of sec.children) {
          items.push({
            label: child.label,
            href: child.href,
            group: sec.label,
            keywords: child.keywords,
            icon: child.icon,
          });
        }
      }
    }
    return items;
  }, [navSections]);

  // Restore sidebar collapse preference client-side (non-PII boolean)
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY);
      if (saved === "1") {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Global Ctrl+K / Cmd+K shortcut for quick portal navigation
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const refreshUser = React.useCallback(async (): Promise<UserType | null> => {
    try {
      const res = await apiFetch("/auth/me");
      if (res.ok) {
        lastAuthCheck = Date.now();
        const user: UserType = await res.json();
        setCurrentUser(user);
        setAuthorized(true);
        return user;
      }
      setCurrentUser(null);
      router.push("/login");
      return null;
    } catch {
      setCurrentUser(null);
      router.push("/login");
      return null;
    }
  }, [router]);

  // Notifications state
  const [notifications, setNotifications] = React.useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = React.useState(false);

  const fetchNotifications = React.useCallback(async () => {
    try {
      const res = await apiFetch("/notifications");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
      }
    } catch (err) {
      console.error("Error fetching notifications:", err);
    }
  }, []);

  React.useEffect(() => {
    if (!authorized) return;
    fetchNotifications();

    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [authorized, fetchNotifications]);

  const handleMarkAsRead = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        );
      }
    } catch (err) {
      console.error("Error marking notification as read:", err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const res = await apiFetch("/notifications/read-all", { method: "POST" });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      }
    } catch (err) {
      console.error("Error marking all notifications as read:", err);
    }
  };

  // Sync server-validated user into React state and purge any legacy client-side PII storage
  React.useLayoutEffect(() => {
    if (initialUser) {
      setCurrentUser(initialUser);
    }
    try {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
    } catch {
      // ignore storage errors
    }
    document.cookie =
      "assec_user_profile=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  }, [initialUser]);

  // Enforce mandatory password change after an administrator reset
  React.useEffect(() => {
    if (
      authorized &&
      currentUser?.mustChangePassword &&
      pathname !== "/portal/perfil"
    ) {
      router.replace("/portal/perfil");
    }
  }, [authorized, currentUser?.mustChangePassword, pathname, router]);

  React.useEffect(() => {
    if (initialUser) {
      lastAuthCheck = Date.now();
      return;
    }

    const checkAuth = async () => {
      const now = Date.now();
      if (now - lastAuthCheck < AUTH_CHECK_COOLDOWN) {
        return;
      }
      await refreshUser();
    };
    void checkAuth();
  }, [initialUser, refreshUser]);

  React.useEffect(() => {
    setMounted(true);

    if (process.env.NODE_ENV === "development") {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const registration of registrations) {
            registration.unregister();
          }
        });
      }
      if ("caches" in window) {
        caches.keys().then((keys) => {
          keys.forEach((k) => caches.delete(k));
        });
      }
    }
  }, []);

  const handleLogout = async () => {
    lastAuthCheck = 0;
    await apiFetch("/auth/logout", { method: "POST" }).catch(() => null);
    try {
      localStorage.removeItem("user");
      localStorage.removeItem("token");
    } catch {
      // ignore
    }
    window.location.href = "/login";
  };

  if (!authorized) {
    return (
      <div className="portal-shell flex min-h-screen items-center justify-center bg-[#F5F6FA]">
        <div className="flex flex-col items-center gap-3 text-[#4B5563]">
          <Loader2 className="h-9 w-9 animate-spin text-[#1D4ED8]" />
          <span className="text-sm font-medium">Carregando portal...</span>
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const portalLabel = mounted ? getRolePortalLabel(userRole) : "Portal ASSEC";
  const roleSubtitle = mounted ? getRoleSubtitle(userRole, userSpecialty) : "...";
  const shortUserName = mounted
    ? userName.split(" ").slice(0, 2).join(" ")
    : "...";

  const renderExpandedNav = (closeDrawerOnClick: boolean) => (
    <div className="space-y-1">
      {navSections.map((section) => {
        if (section.kind === "link") {
          const Icon = section.icon;
          const active = isRouteActive(pathname, section.href);
          return (
            <Link
              key={section.href}
              href={section.href}
              onClick={closeDrawerOnClick ? () => setMobileOpen(false) : undefined}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                active
                  ? "bg-[#EFF4FF] text-[#1D4ED8] font-semibold"
                  : "text-[#374151] font-medium hover:bg-[#F5F6FA] hover:text-[#111827]"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active ? "text-[#1D4ED8]" : "text-[#6B7280]"
                }`}
              />
              <span className="truncate">{section.label}</span>
            </Link>
          );
        }

        const GroupIcon = section.icon;
        const isGroupOpen = Boolean(openGroups[section.id]);
        const hasActiveChild = section.children.some((c) =>
          isRouteActive(pathname, c.href)
        );

        return (
          <div key={section.id} className="pt-1">
            <button
              type="button"
              onClick={() =>
                setOpenGroups((prev) => ({
                  ...prev,
                  [section.id]: !prev[section.id],
                }))
              }
              aria-expanded={isGroupOpen}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                hasActiveChild && !isGroupOpen
                  ? "bg-[#EFF4FF]/70 text-[#1D4ED8] font-semibold"
                  : "text-[#374151] font-medium hover:bg-[#F5F6FA] hover:text-[#111827]"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <GroupIcon
                  className={`h-4 w-4 shrink-0 ${
                    hasActiveChild ? "text-[#1D4ED8]" : "text-[#6B7280]"
                  }`}
                />
                <span className="truncate">{section.label}</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-[#9CA3AF] shrink-0 transition-transform duration-200 ${
                  isGroupOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isGroupOpen && (
              <div className="mt-1 ml-5 pl-3 border-l border-[#E6E8F0] space-y-0.5">
                {section.children.map((child) => {
                  const ChildIcon = child.icon;
                  const active = isRouteActive(pathname, child.href);
                  return (
                    <Link
                      key={child.href}
                      href={child.href}
                      onClick={
                        closeDrawerOnClick ? () => setMobileOpen(false) : undefined
                      }
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                        active
                          ? "bg-[#EFF4FF] text-[#1D4ED8] font-semibold"
                          : "text-[#4B5563] font-medium hover:bg-[#F5F6FA] hover:text-[#111827]"
                      }`}
                    >
                      <ChildIcon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? "text-[#1D4ED8]" : "text-[#9CA3AF]"
                        }`}
                      />
                      <span className="truncate">{child.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const renderCollapsedNav = () => (
    <div className="space-y-1.5 flex flex-col items-center">
      {navSections.map((section, idx) => {
        if (section.kind === "link") {
          const Icon = section.icon;
          const active = isRouteActive(pathname, section.href);
          return (
            <Link
              key={section.href}
              href={section.href}
              title={section.label}
              aria-label={section.label}
              className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                active
                  ? "bg-[#EFF4FF] text-[#1D4ED8]"
                  : "text-[#4B5563] hover:bg-[#F5F6FA] hover:text-[#111827]"
              }`}
            >
              <Icon className="h-4 w-4" />
            </Link>
          );
        }

        return (
          <React.Fragment key={section.id}>
            {idx > 0 && <div className="w-6 h-px bg-[#E6E8F0] my-1" />}
            {section.children.map((child) => {
              const ChildIcon = child.icon;
              const active = isRouteActive(pathname, child.href);
              return (
                <Link
                  key={child.href}
                  href={child.href}
                  title={`${section.label} · ${child.label}`}
                  aria-label={child.label}
                  className={`h-9 w-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    active
                      ? "bg-[#EFF4FF] text-[#1D4ED8]"
                      : "text-[#4B5563] hover:bg-[#F5F6FA] hover:text-[#111827]"
                  }`}
                >
                  <ChildIcon className="h-4 w-4" />
                </Link>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <div className="portal-shell min-h-screen flex flex-col bg-[#F5F6FA] text-[#111827]">
      {/* Global Compact Navy Topbar */}
      <header className="sticky top-0 z-30 h-[52px] bg-[#071A2D] text-white border-b border-white/10 px-4 lg:px-5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Abrir menu lateral"
            className="lg:hidden p-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href="/portal"
            className="flex items-center gap-2.5 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-md"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/escudo-logo.webp"
              alt="ASSEC"
              className="h-7 w-7 object-contain shrink-0"
            />
            <span className="font-semibold text-sm tracking-tight text-white">
              ASSEC
            </span>
          </Link>

          <span className="hidden sm:inline-flex items-center text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#F0C75E] border border-[#D4AF37]/30 truncate">
            {portalLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Quick Search Trigger (Desktop) */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="hidden sm:inline-flex items-center gap-2.5 h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs text-slate-200 transition-colors"
            aria-label="Abrir busca rápida do portal"
          >
            <Search className="h-3.5 w-3.5 text-slate-300" />
            <span className="text-slate-300">Pesquisar no portal...</span>
            <kbd className="hidden md:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/25 text-slate-300 border border-white/10">
              Ctrl K
            </kbd>
          </button>

          {/* Quick Search Trigger (Mobile) */}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="sm:hidden p-1.5 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Pesquisar no portal"
          >
            <Search className="h-4.5 w-4.5" />
          </button>

          <Link
            href="/"
            className="hidden md:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Site</span>
          </Link>

          {/* Click outside overlay for notifications */}
          {showNotifications && (
            <div
              className="fixed inset-0 z-40 bg-transparent"
              onClick={() => setShowNotifications(false)}
            />
          )}

          {/* Notification Bell */}
          <div className="relative z-50">
            <button
              type="button"
              onClick={() => setShowNotifications(!showNotifications)}
              className="p-1.5 text-slate-200 hover:text-white hover:bg-white/10 rounded-lg relative transition-colors focus:outline-none"
              aria-label="Notificações"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 bg-rose-500 text-white rounded-full flex items-center justify-center text-[10px] font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-white text-[#111827] border border-[#E6E8F0] rounded-xl shadow-lg overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="px-4 py-3 border-b border-[#F0F1F6] bg-[#FAFBFD] flex justify-between items-center">
                  <span className="font-semibold text-xs text-[#111827]">
                    Notificações
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                    >
                      Marcar todas como lidas
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#F0F1F6]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#6B7280]">
                      Nenhuma notificação encontrada.
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <div
                        key={notif.id}
                        className={`px-4 py-3 text-left transition-colors flex gap-2.5 items-start ${
                          notif.read
                            ? "bg-white"
                            : "bg-[#EFF4FF]/55 hover:bg-[#EFF4FF]/80"
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <h4
                            className={`text-xs font-semibold truncate ${
                              notif.read ? "text-[#374151]" : "text-[#111827]"
                            }`}
                          >
                            {notif.title}
                          </h4>
                          <p className="text-[11px] text-[#4B5563] mt-0.5 leading-normal">
                            {notif.content}
                          </p>
                          <span className="text-[10px] text-[#6B7280] mt-1 block">
                            {new Date(notif.createdAt).toLocaleDateString("pt-BR")} às{" "}
                            {new Date(notif.createdAt).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        {!notif.read && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(notif.id, e)}
                            className="text-[#6B7280] hover:text-[#1D4ED8] p-1 rounded hover:bg-white shrink-0 self-center"
                            title="Marcar como lida"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <Link
            href="/portal/perfil"
            className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg hover:bg-white/10 transition-colors"
          >
            {!mounted ? (
              <div className="h-7 w-7 rounded-full bg-white/15 animate-pulse" />
            ) : userPhoto ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={userPhoto}
                alt={userName}
                className="h-7 w-7 rounded-full object-cover border border-white/25"
              />
            ) : (
              <div className="h-7 w-7 rounded-full bg-[#D4AF37] text-[#071A2D] flex items-center justify-center font-semibold text-xs">
                {userName.substring(0, 2).toUpperCase()}
              </div>
            )}
            <span className="hidden md:inline text-xs font-medium text-slate-100 max-w-[140px] truncate">
              {shortUserName}
            </span>
          </Link>
        </div>
      </header>

      {/* Body Wrapper */}
      <div className="flex flex-1 min-h-0">
        {/* Desktop Collapsible Light Sidebar */}
        <aside
          className={`hidden lg:flex flex-col bg-white border-r border-[#E6E8F0] sticky top-[52px] h-[calc(100vh-52px)] shrink-0 relative transition-[width] duration-200 ${
            sidebarCollapsed ? "w-[68px]" : "w-[252px]"
          }`}
        >
          {/* Collapse toggle button on border */}
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            aria-label={
              sidebarCollapsed ? "Expandir barra lateral" : "Recolher barra lateral"
            }
            title={sidebarCollapsed ? "Expandir menu" : "Recolher menu"}
            className="absolute -right-3 top-5 z-20 h-6 w-6 rounded-full bg-white border border-[#E6E8F0] text-[#6B7280] hover:text-[#111827] hover:border-[#CBD5E1] flex items-center justify-center shadow-sm transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronsRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronsLeft className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Sidebar top quick search box */}
          <div className="p-3 border-b border-[#F0F1F6] shrink-0">
            {sidebarCollapsed ? (
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                title="Buscar no portal (Ctrl+K)"
                aria-label="Buscar no portal"
                className="h-9 w-9 mx-auto rounded-lg bg-[#F5F6FA] hover:bg-[#ECEEF4] border border-[#E6E8F0] text-[#6B7280] hover:text-[#111827] flex items-center justify-center transition-colors"
              >
                <Search className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F6FA] hover:bg-[#ECEEF4] border border-[#E6E8F0] text-xs text-[#6B7280] hover:text-[#374151] transition-colors"
              >
                <span className="flex items-center gap-2 truncate">
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Ir para...</span>
                </span>
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#E6E8F0] text-[#6B7280]">
                  Ctrl K
                </kbd>
              </button>
            )}
          </div>

          {/* Navigation tree */}
          <nav
            aria-label="Menu do portal"
            className="flex-1 overflow-y-auto portal-sidebar-scroll px-3 py-3"
          >
            {!mounted ? (
              <div className="space-y-2">
                <div className="h-8 bg-[#F3F4F8] rounded-lg animate-pulse" />
                <div className="h-8 bg-[#F3F4F8] rounded-lg animate-pulse" />
                <div className="h-8 bg-[#F3F4F8] rounded-lg animate-pulse" />
                <div className="h-8 bg-[#F3F4F8] rounded-lg animate-pulse" />
              </div>
            ) : sidebarCollapsed ? (
              renderCollapsedNav()
            ) : (
              renderExpandedNav(false)
            )}
          </nav>

          {/* Sidebar Footer */}
          <div className="p-3 border-t border-[#F0F1F6] space-y-2 shrink-0 bg-[#FAFBFD]">
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 px-2 py-1.5">
                {!mounted ? (
                  <div className="h-8 w-8 rounded-full bg-[#ECEEF4] animate-pulse shrink-0" />
                ) : userPhoto ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={userPhoto}
                    alt={userName}
                    className="h-8 w-8 rounded-full object-cover border border-[#E6E8F0] shrink-0"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-[#071A2D] text-[#F0C75E] flex items-center justify-center font-semibold text-xs shrink-0">
                    {userName.substring(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#111827] truncate">
                    {mounted ? userName : "..."}
                  </span>
                  <span className="block text-[11px] text-[#6B7280] truncate">
                    {roleSubtitle}
                  </span>
                </div>
              </div>
            )}

            <div className={sidebarCollapsed ? "flex flex-col items-center gap-1" : "space-y-1"}>
              <Link
                href="/"
                title="Voltar ao Site"
                className={
                  sidebarCollapsed
                    ? "h-9 w-9 rounded-lg flex items-center justify-center text-[#4B5563] hover:bg-[#ECEEF4] hover:text-[#111827] transition-colors"
                    : "flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#4B5563] hover:bg-[#ECEEF4] hover:text-[#111827] transition-colors"
                }
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span>Voltar ao Site</span>}
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                title="Sair"
                className={
                  sidebarCollapsed
                    ? "h-9 w-9 rounded-lg flex items-center justify-center text-[#4B5563] hover:bg-rose-50 hover:text-rose-600 transition-colors"
                    : "w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#4B5563] hover:bg-rose-50 hover:text-rose-600 transition-colors"
                }
              >
                <LogOut className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span>Sair</span>}
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#071A2D]/45 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />

            <aside className="relative flex w-72 max-w-[85vw] flex-col bg-white text-[#111827] border-r border-[#E6E8F0] h-full animate-in slide-in-from-left duration-200">
              <div className="h-[52px] flex items-center justify-between px-4 bg-[#071A2D] text-white shrink-0">
                <div className="flex items-center gap-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/escudo-logo.webp"
                    alt="ASSEC"
                    className="h-6 w-6 object-contain"
                  />
                  <span className="font-semibold text-sm text-white">ASSEC</span>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#F0C75E] border border-[#D4AF37]/30">
                    {portalLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Fechar menu"
                  className="text-slate-300 hover:text-white p-1 rounded-md"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="p-3 border-b border-[#F0F1F6] bg-[#FAFBFD] flex items-center gap-3">
                {!mounted ? (
                  <div className="h-9 w-9 rounded-full bg-[#ECEEF4] animate-pulse" />
                ) : userPhoto ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={userPhoto}
                    alt={userName}
                    className="h-9 w-9 rounded-full object-cover border border-[#E6E8F0]"
                  />
                ) : (
                  <div className="h-9 w-9 rounded-full bg-[#071A2D] text-[#F0C75E] flex items-center justify-center font-semibold text-xs">
                    {userName.substring(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#111827] truncate">
                    {mounted ? userName : "..."}
                  </span>
                  <span className="block text-[11px] text-[#6B7280] truncate">
                    {roleSubtitle}
                  </span>
                </div>
              </div>

              <div className="p-3 border-b border-[#F0F1F6]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setCommandOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F5F6FA] border border-[#E6E8F0] text-xs text-[#6B7280]"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Ir para página...</span>
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto portal-sidebar-scroll p-3">
                {mounted && renderExpandedNav(true)}
              </nav>

              <div className="p-3 border-t border-[#F0F1F6] space-y-1 bg-[#FAFBFD] shrink-0">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#4B5563] hover:bg-[#ECEEF4] hover:text-[#111827]"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Voltar ao Site</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#4B5563] hover:bg-rose-50 hover:text-rose-600"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sair</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Body */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 lg:py-7 overflow-y-auto">
          <div className="max-w-[1380px] mx-auto">
            <PortalUserContext.Provider
              value={{
                user: currentUser,
                setUser: setCurrentUser,
                refreshUser,
              }}
            >
              {children}
            </PortalUserContext.Provider>
          </div>
        </main>
      </div>

      {/* Role-scoped Quick Navigation Command Modal */}
      <PortalCommandModal
        open={commandOpen}
        onOpenChange={setCommandOpen}
        items={commandItems}
      />
    </div>
  );
}
