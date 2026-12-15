"use client";

import * as React from "react";
import Link from "next/link";
import {
  Calendar,
  CreditCard,
  User,
  ShieldCheck,
  Clock,
  PlusCircle,
  Plus,
  Newspaper,
  Video,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Users,
  DollarSign,
  Activity,
  FileText,
  Heart,
  Loader2,
  Landmark,
  Megaphone,
  Terminal,
  HeartHandshake,
  Mail,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { User as UserType, ScheduleSlot, FinancialStats } from "@/lib/types";
import { AdminAnalyticsSection } from "@/components/analytics/AdminAnalyticsSection";
import { usePortalUser } from "../PortalUserContext";
import {
  PortalPageHeader,
  PortalCard,
  MetricSparkCard,
  StatusBadge,
  SettingsRowList,
  SettingsRow,
  PortalTableSkeleton,
  StatusBadgeVariant,
} from "@/components/portal/ui";

interface ScheduleItem {
  id: string;
  type: string;
  title: string;
  date: string;
  time: string;
  info?: string;
  status: string;
  createdAt: string;
}

const PRIMARY_BTN_CLS =
  "inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-medium transition-colors whitespace-nowrap";
const SECONDARY_BTN_CLS =
  "inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-lg bg-white hover:bg-[#F5F6FA] text-[#111827] border border-[#D8DCE6] text-xs font-medium transition-colors whitespace-nowrap";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

function getRoleBadgeVariant(role: string): StatusBadgeVariant {
  switch (role) {
    case "ADMIN":
      return "gold";
    case "PRESIDENT":
      return "info";
    case "PROFESSIONAL":
      return "info";
    case "CONTABILIDADE":
      return "success";
    case "EDITOR":
      return "warning";
    default:
      return "neutral";
  }
}

function getScheduleStatusVariant(status: string): StatusBadgeVariant {
  if (
    status === "Confirmado" ||
    status === "Concluído" ||
    status === "Agendado"
  ) {
    return "success";
  }
  if (status === "Cancelado") {
    return "danger";
  }
  return "warning";
}

interface MonthlyCashFlowChartProps {
  monthlyData: NonNullable<FinancialStats["monthly"]>;
  loading: boolean;
}

function MonthlyCashFlowChart({
  monthlyData,
  loading,
}: MonthlyCashFlowChartProps) {
  const gradientPrefix = React.useId().replace(/:/g, "");

  if (loading) {
    return <PortalTableSkeleton rows={4} cols={3} />;
  }

  if (monthlyData.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-[#6B7280]">
        Nenhum histórico mensal registrado até o momento.
      </div>
    );
  }

  const ordered = monthlyData.slice().reverse();
  const maxVal = Math.max(
    ...ordered.map((d) => Math.max(d.income, d.expense)),
    1
  );
  const width = 500;
  const height = 150;
  const padding = 25;
  const chartW = width - padding * 2;
  const chartH = height - padding * 2;

  let incomePoints = "";
  let expensePoints = "";
  const chartLabels: string[] = [];

  ordered.forEach((d, idx) => {
    const x = padding + (idx / Math.max(ordered.length - 1, 1)) * chartW;
    const incomeY = height - padding - (d.income / maxVal) * chartH;
    const expenseY = height - padding - (d.expense / maxVal) * chartH;
    incomePoints += `${idx === 0 ? "M" : "L"} ${x} ${incomeY} `;
    expensePoints += `${idx === 0 ? "M" : "L"} ${x} ${expenseY} `;
    chartLabels.push(d.month);
  });

  return (
    <div className="space-y-3">
      <div className="bg-[#FAFBFD] p-4 rounded-xl border border-[#E6E8F0]">
        <svg
          viewBox="0 0 500 150"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Evolução do fluxo de caixa mensal"
        >
          <defs>
            <linearGradient
              id={`${gradientPrefix}-income`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
            <linearGradient
              id={`${gradientPrefix}-expense`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            x1="25"
            y1="25"
            x2="475"
            y2="25"
            stroke="#E6E8F0"
            strokeDasharray="3,3"
          />
          <line
            x1="25"
            y1="75"
            x2="475"
            y2="75"
            stroke="#E6E8F0"
            strokeDasharray="3,3"
          />
          <line
            x1="25"
            y1="125"
            x2="475"
            y2="125"
            stroke="#D8DCE6"
            strokeWidth="1.25"
          />

          {incomePoints && (
            <path
              d={`${incomePoints} L 475 125 L 25 125 Z`}
              fill={`url(#${gradientPrefix}-income)`}
            />
          )}
          {expensePoints && (
            <path
              d={`${expensePoints} L 475 125 L 25 125 Z`}
              fill={`url(#${gradientPrefix}-expense)`}
            />
          )}

          {incomePoints && (
            <path
              d={incomePoints}
              fill="none"
              stroke="#10b981"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {expensePoints && (
            <path
              d={expensePoints}
              fill="none"
              stroke="#f43f5e"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {ordered.map((d, idx) => {
            const x = padding + (idx / Math.max(ordered.length - 1, 1)) * chartW;
            const incomeY = height - padding - (d.income / maxVal) * chartH;
            const expenseY = height - padding - (d.expense / maxVal) * chartH;

            return (
              <g key={`${d.month}-${idx}`}>
                <circle
                  cx={x}
                  cy={incomeY}
                  r="3.25"
                  className="fill-emerald-500 stroke-white stroke-2"
                />
                <circle
                  cx={x}
                  cy={expenseY}
                  r="3.25"
                  className="fill-rose-500 stroke-white stroke-2"
                />
              </g>
            );
          })}
        </svg>

        <div className="flex justify-between px-4 mt-2 text-[11px] font-medium text-[#6B7280]">
          {chartLabels.map((label, i) => (
            <span key={`${label}-${i}`}>{label}</span>
          ))}
        </div>
      </div>

      <div className="flex justify-center gap-5 text-xs font-medium text-[#4B5563]">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full" />
          Receitas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 bg-rose-500 rounded-full" />
          Despesas
        </span>
      </div>
    </div>
  );
}

export default function PortalPage() {
  const { user } = usePortalUser();
  const [schedules, setSchedules] = React.useState<ScheduleItem[]>([]);
  const [slots, setSlots] = React.useState<ScheduleSlot[]>([]);
  const [users, setUsers] = React.useState<UserType[]>([]);
  const [finStats, setFinStats] = React.useState<FinancialStats | null>(null);
  const [noticesCount, setNoticesCount] = React.useState(0);
  const [benefitsCount, setBenefitsCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      try {
        if (user.role === "ADMIN") {
          const res = await apiFetch("/users");
          if (res.ok) {
            const data = await res.json();
            setUsers(data);
          }
        } else if (user.role === "PRESIDENT" || user.role === "CONTABILIDADE") {
          const [resUsers, resScheds, resFin] = await Promise.all([
            apiFetch("/users"),
            apiFetch("/schedules/admin/list"),
            apiFetch("/financials/stats"),
          ]);
          if (resUsers.ok) {
            setUsers(await resUsers.json());
          }
          if (resScheds.ok) {
            setSchedules(await resScheds.json());
          }
          if (resFin.ok) {
            setFinStats(await resFin.json());
          }
        } else if (user.role === "EDITOR") {
          const [resNotices, resBenefits] = await Promise.all([
            apiFetch("/notices"),
            apiFetch("/benefits"),
          ]);
          if (resNotices.ok) {
            const nData = await resNotices.json();
            setNoticesCount(nData.length);
          }
          if (resBenefits.ok) {
            const bData = await resBenefits.json();
            setBenefitsCount(bData.length);
          }
        } else if (user.role === "PROFESSIONAL") {
          const res = await apiFetch("/slots");
          if (res.ok) {
            const data = await res.json();
            setSlots(data);
          }
        } else {
          const res = await apiFetch("/schedules");
          if (res.ok) {
            const data = await res.json();
            setSchedules(data);
          }
        }
      } catch (err) {
        console.error("Error fetching portal data:", err);
      } finally {
        setLoading(false);
      }
    };

    void fetchData();
  }, [user]);

  if (!mounted || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center bg-transparent">
        <div className="flex flex-col items-center gap-3 text-[#4B5563]">
          <Loader2 className="h-9 w-9 animate-spin text-[#1D4ED8]" />
          <span className="text-xs font-medium">Carregando visão geral...</span>
        </div>
      </div>
    );
  }

  // --- Admin Dashboard Render ---
  if (user.role === "ADMIN") {
    const totalUsers = users.length;
    const associates = users.filter((u) => u.role === "USER").length;
    const professionals = users.filter((u) => u.role === "PROFESSIONAL").length;
    const admins = users.filter((u) => u.role === "ADMIN").length;

    const recentUsers = [...users]
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      )
      .slice(0, 5);

    return (
      <div className="space-y-6">
        <PortalPageHeader
          title="Visão geral"
          description="Supervisione contas ativas, permissões, dependentes e métricas de acesso do portal ASSEC."
          breadcrumbs={[{ label: "Portal" }, { label: "Visão geral" }]}
          actions={
            <>
              <Link href="/dashboard" className={SECONDARY_BTN_CLS}>
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Métricas</span>
              </Link>
              <Link href="/portal/usuarios" className={PRIMARY_BTN_CLS}>
                <Users className="h-3.5 w-3.5" />
                <span>Gerenciar usuários</span>
              </Link>
            </>
          }
        />

        {/* Context Summary Strip (hPanel style) */}
        <PortalCard>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#111827] truncate">
                  Olá, {user.name}
                </h2>
                <StatusBadge label="Controle Root" variant="gold" />
                <StatusBadge label="Em atividade" variant="success" />
              </div>
              <p className="text-xs text-[#6B7280]">
                Sessão administrativa autenticada ({user.email}) ·{" "}
                <span className="font-medium text-[#374151]">
                  {loading ? "..." : `${totalUsers} contas registradas`}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/portal/dependentes/aprovacao"
                className={SECONDARY_BTN_CLS}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Aprovar dependentes</span>
              </Link>
              <Link href="/portal/terminal" className={SECONDARY_BTN_CLS}>
                <Terminal className="h-3.5 w-3.5 text-[#4B5563]" />
                <span>Terminal Root</span>
              </Link>
            </div>
          </div>
        </PortalCard>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricSparkCard
            label="Total de usuários"
            value={loading ? "..." : totalUsers}
            subtitle="Contas ativas no portal"
            icon={<Users className="h-4 w-4" />}
            sparkline={[
              Math.max(1, totalUsers - 4),
              Math.max(1, totalUsers - 2),
              Math.max(1, totalUsers - 1),
              totalUsers,
            ]}
            sparkColor="#1D4ED8"
            href="/portal/usuarios"
            loading={loading}
          />
          <MetricSparkCard
            label="Associados"
            value={loading ? "..." : associates}
            subtitle="Perfil padrão de filiado"
            icon={<ShieldCheck className="h-4 w-4" />}
            sparkline={[
              Math.max(0, associates - 3),
              Math.max(0, associates - 2),
              Math.max(0, associates - 1),
              associates,
            ]}
            sparkColor="#10B981"
            loading={loading}
          />
          <MetricSparkCard
            label="Profissionais"
            value={loading ? "..." : professionals}
            subtitle="Especialistas credenciados"
            icon={<User className="h-4 w-4" />}
            sparkline={[
              Math.max(0, professionals - 1),
              professionals,
              professionals,
              professionals,
            ]}
            sparkColor="#3B82F6"
            loading={loading}
          />
          <MetricSparkCard
            label="Administradores"
            value={loading ? "..." : admins}
            subtitle="Acesso privilegiado"
            icon={<Clock className="h-4 w-4" />}
            sparkline={[admins, admins, admins, admins]}
            sparkColor="#B8960C"
            loading={loading}
          />
        </div>

        {/* Recent Users + Quick Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <PortalCard
            className="lg:col-span-2"
            title="Usuários registrados recentemente"
            description="Últimos cadastros realizados ou atualizados na plataforma"
            action={
              <Link
                href="/portal/usuarios"
                className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
              >
                <span>Gerenciar todos</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {loading ? (
              <PortalTableSkeleton rows={5} cols={3} />
            ) : recentUsers.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6B7280]">
                Nenhum usuário cadastrado no sistema.
              </div>
            ) : (
              <div className="divide-y divide-[#F0F1F6]">
                {recentUsers.map((u) => (
                  <div
                    key={u.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-[#F5F6FA] border border-[#E6E8F0] text-[#374151] flex items-center justify-center text-xs font-semibold shrink-0">
                        {u.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#111827] truncate">
                          {u.name}
                        </p>
                        <p className="text-xs text-[#6B7280] truncate">
                          {u.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge
                        label={u.role}
                        variant={getRoleBadgeVariant(u.role)}
                        dot={false}
                      />
                      <StatusBadge
                        label={u.status || "Ativo"}
                        variant={
                          (u.status || "Ativo").toLowerCase() === "ativo"
                            ? "success"
                            : "neutral"
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PortalCard>

          <PortalCard
            title="Ações rápidas"
            description="Atalhos operacionais da administração"
          >
            <SettingsRowList>
              <SettingsRow
                icon={<Users className="h-4 w-4" />}
                title="Gerenciar usuários"
                description="Cadastre profissionais e edite papéis de acesso."
                href="/portal/usuarios"
              />
              <SettingsRow
                icon={<ShieldCheck className="h-4 w-4" />}
                title="Aprovar dependentes"
                description="Analise documentos anexados pelos associados."
                href="/portal/dependentes/aprovacao"
              />
              <SettingsRow
                icon={<Landmark className="h-4 w-4" />}
                title="Fluxo financeiro"
                description="Supervisione lançamentos e balanço do caixa."
                href="/portal/financas"
              />
              <SettingsRow
                icon={<Megaphone className="h-4 w-4" />}
                title="Campanhas"
                description="Acompanhe links de filiação e conversões."
                href="/campanhas"
              />
            </SettingsRowList>
          </PortalCard>
        </div>

        {/* Analytics Section */}
        <AdminAnalyticsSection />
      </div>
    );
  }

  // --- Contabilidade Dashboard Render ---
  if (user.role === "CONTABILIDADE") {
    const monthlyData = finStats?.monthly || [];
    const orderedMonthly = monthlyData.slice().reverse();
    const incomeSeries = orderedMonthly.map((d) => d.income);
    const expenseSeries = orderedMonthly.map((d) => d.expense);
    const balanceSeries = orderedMonthly.map((d) => d.income - d.expense);

    return (
      <div className="space-y-6">
        <PortalPageHeader
          title="Visão geral"
          description="Gerencie lançamentos de caixa, acompanhe receitas/despesas e exporte relatórios."
          breadcrumbs={[{ label: "Portal" }, { label: "Gestão Contábil" }]}
          actions={
            <Link href="/portal/financas" className={PRIMARY_BTN_CLS}>
              <Plus className="h-3.5 w-3.5" />
              <span>Novo lançamento</span>
            </Link>
          }
        />

        <PortalCard>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#111827]">
                  Olá, {user.name}
                </h2>
                <StatusBadge label="Gestão Contábil" variant="success" />
              </div>
              <p className="text-xs text-[#6B7280]">
                Painel consolidado de receitas, despesas e evolução mensal do caixa da ASSEC.
              </p>
            </div>
            <Link href="/portal/financas" className={SECONDARY_BTN_CLS}>
              <Landmark className="h-3.5 w-3.5" />
              <span>Abrir livro caixa</span>
            </Link>
          </div>
        </PortalCard>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MetricSparkCard
            label="Total de receitas"
            value={
              loading
                ? "..."
                : formatCurrency(finStats?.totalIncome ?? 0)
            }
            subtitle="Entradas acumuladas"
            icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
            sparkline={incomeSeries}
            sparkColor="#10B981"
            loading={loading}
          />
          <MetricSparkCard
            label="Total de despesas"
            value={
              loading
                ? "..."
                : formatCurrency(finStats?.totalExpense ?? 0)
            }
            subtitle="Saídas acumuladas"
            icon={<TrendingDown className="h-4 w-4 text-rose-600" />}
            sparkline={expenseSeries}
            sparkColor="#F43F5E"
            loading={loading}
          />
          <MetricSparkCard
            label="Saldo atual em caixa"
            value={
              loading
                ? "..."
                : formatCurrency(finStats?.balance ?? 0)
            }
            subtitle="Resultado líquido consolidado"
            icon={<DollarSign className="h-4 w-4 text-[#1D4ED8]" />}
            sparkline={balanceSeries}
            sparkColor="#1D4ED8"
            loading={loading}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <PortalCard
            className="lg:col-span-2"
            title="Evolução do fluxo de caixa mensal"
            description="Comparativo entre entradas e saídas por competência"
            icon={<Activity className="h-4 w-4 text-[#1D4ED8]" />}
          >
            <MonthlyCashFlowChart
              monthlyData={monthlyData}
              loading={loading}
            />
          </PortalCard>

          <PortalCard
            title="Ações do caixa"
            description="Ferramentas contábeis rápidas"
          >
            <SettingsRowList>
              <SettingsRow
                icon={<Landmark className="h-4 w-4" />}
                title="Lançamentos completos"
                description="Planilha geral de receitas e despesas registradas."
                href="/portal/financas"
              />
              <SettingsRow
                icon={<FileText className="h-4 w-4" />}
                title="Exportar relatórios"
                description="Gere planilhas em CSV ou demonstrativos em PDF."
                href="/portal/financas"
              />
              <SettingsRow
                icon={<Megaphone className="h-4 w-4" />}
                title="Campanhas"
                description="Acompanhe inscrições e repasses por campanha."
                href="/campanhas"
              />
            </SettingsRowList>
          </PortalCard>
        </div>
      </div>
    );
  }

  // --- Editor Dashboard Render ---
  if (user.role === "EDITOR") {
    return (
      <div className="space-y-6">
        <PortalPageHeader
          title="Visão geral"
          description="Publique comunicados oficiais, mantenha convênios atualizados e gerencie os vídeos do portal."
          breadcrumbs={[{ label: "Portal" }, { label: "Editorial" }]}
          actions={
            <Link href="/dashboard/notices" className={PRIMARY_BTN_CLS}>
              <Plus className="h-3.5 w-3.5" />
              <span>Publicar notícia</span>
            </Link>
          }
        />

        <PortalCard>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#111827]">
                  Olá, {user.name}
                </h2>
                <StatusBadge
                  label="Redação e Comunicação"
                  variant="info"
                />
              </div>
              <p className="text-xs text-[#6B7280]">
                Central editorial da ASSEC Ceará para avisos, benefícios e Shorts.
              </p>
            </div>
            <Link href="/dashboard" className={SECONDARY_BTN_CLS}>
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Ver métricas</span>
            </Link>
          </div>
        </PortalCard>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MetricSparkCard
            label="Notícias publicadas"
            value={loading ? "..." : noticesCount}
            subtitle="Boletins e comunicados ativos"
            icon={<Newspaper className="h-4 w-4 text-[#1D4ED8]" />}
            sparkline={[
              Math.max(0, noticesCount - 2),
              Math.max(0, noticesCount - 1),
              noticesCount,
            ]}
            sparkColor="#1D4ED8"
            href="/dashboard/notices"
            loading={loading}
          />
          <MetricSparkCard
            label="Benefícios & convênios"
            value={loading ? "..." : benefitsCount}
            subtitle="Parcerias visíveis no portal"
            icon={<Heart className="h-4 w-4 text-rose-500" />}
            sparkline={[
              Math.max(0, benefitsCount - 1),
              benefitsCount,
              benefitsCount,
            ]}
            sparkColor="#F43F5E"
            href="/dashboard/benefits"
            loading={loading}
          />
          <MetricSparkCard
            label="Canal de Shorts"
            value="Ativo"
            subtitle="Vídeos verticais na página inicial"
            badge="Online"
            badgeVariant="success"
            icon={<Video className="h-4 w-4 text-amber-600" />}
            href="/dashboard/videos"
            loading={loading}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <PortalCard
            className="lg:col-span-2"
            title="Painel de edição rápida"
            description="Acesse diretamente os módulos de publicação e aprovação"
          >
            <SettingsRowList>
              <SettingsRow
                icon={<FileText className="h-4 w-4 text-[#1D4ED8]" />}
                title="Avisos e notícias"
                description="Crie comunicados urgentes, notas institucionais e matérias com editor avançado."
                href="/dashboard/notices"
              />
              <SettingsRow
                icon={<Heart className="h-4 w-4 text-rose-500" />}
                title="Convênios e benefícios"
                description="Atualize parcerias educacionais, planos de saúde, turismo e descontos."
                href="/dashboard/benefits"
              />
              <SettingsRow
                icon={<Video className="h-4 w-4 text-amber-600" />}
                title="Vídeos Shorts"
                description="Compartilhe vídeos verticais de eventos ou orientações para o feed."
                href="/dashboard/videos"
              />
              <SettingsRow
                icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
                title="Aprovar dependentes"
                description="Valide documentação enviada pelos associados antes da liberação."
                href="/portal/dependentes/aprovacao"
              />
            </SettingsRowList>
          </PortalCard>

          <PortalCard
            title="Diretrizes editoriais"
            description="Boas práticas de publicação no portal"
          >
            <div className="space-y-3 text-xs text-[#4B5563] leading-relaxed">
              <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E6E8F0]">
                <strong className="text-[#111827] block mb-0.5">
                  Notícias e capas
                </strong>
                Use imagens leves (WebP/JPEG) e resumos objetivos para bom
                compartilhamento no WhatsApp.
              </div>
              <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E6E8F0]">
                <strong className="text-[#111827] block mb-0.5">
                  Convênios
                </strong>
                Preencha cidade/localização e regras de utilização para facilitar
                a busca dos associados.
              </div>
              <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#E6E8F0]">
                <strong className="text-[#111827] block mb-0.5">
                  Vídeos Shorts
                </strong>
                Prefira formato vertical (9:16) e duração recomendada abaixo de
                60 segundos.
              </div>
            </div>
          </PortalCard>
        </div>
      </div>
    );
  }

  // --- President Dashboard Render ---
  if (user.role === "PRESIDENT") {
    const associates = users.filter((u) => u.role === "USER").length;

    const recentSchedules = [...schedules]
      .sort(
        (a, b) =>
          new Date(b.createdAt || 0).getTime() -
          new Date(a.createdAt || 0).getTime()
      )
      .slice(0, 4);

    const monthlyData = finStats?.monthly || [];
    const balanceSeries = monthlyData
      .slice()
      .reverse()
      .map((d) => d.income - d.expense);

    return (
      <div className="space-y-6">
        <PortalPageHeader
          title="Visão geral"
          description="Acompanhe associados ativos, estatísticas de demandas, métricas do portal e prestação de contas."
          breadcrumbs={[{ label: "Portal" }, { label: "Diretoria Executiva" }]}
          actions={
            <>
              <Link href="/portal/demandas" className={SECONDARY_BTN_CLS}>
                <FileText className="h-3.5 w-3.5" />
                <span>Ver demandas</span>
              </Link>
              <Link href="/portal/financas" className={PRIMARY_BTN_CLS}>
                <Landmark className="h-3.5 w-3.5" />
                <span>Ver finanças</span>
              </Link>
            </>
          }
        />

        {/* Context Summary & Quick Links */}
        <PortalCard>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#111827]">
                  Olá, {user.name}
                </h2>
                <StatusBadge label="Diretoria Executiva" variant="gold" />
                <StatusBadge label="Em atividade" variant="success" />
              </div>
              <p className="text-xs text-[#6B7280]">
                Supervisão executiva de transparência, demandas e balanço
                financeiro da associação.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <Link href="/portal/noticias" className={SECONDARY_BTN_CLS}>
                <FileText className="h-3.5 w-3.5 text-[#1D4ED8]" />
                <span>Avisos</span>
              </Link>
              <Link href="/portal/beneficios" className={SECONDARY_BTN_CLS}>
                <Heart className="h-3.5 w-3.5 text-rose-500" />
                <span>Convênios</span>
              </Link>
              <Link
                href="/portal/dependentes/aprovacao"
                className={SECONDARY_BTN_CLS}
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Dependentes</span>
              </Link>
            </div>
          </div>
        </PortalCard>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MetricSparkCard
            label="Associados ativos"
            value={loading ? "..." : associates}
            subtitle="Base cadastrada no portal"
            icon={<Users className="h-4 w-4 text-[#1D4ED8]" />}
            sparkline={[
              Math.max(0, associates - 3),
              Math.max(0, associates - 1),
              associates,
            ]}
            sparkColor="#1D4ED8"
            loading={loading}
          />
          <MetricSparkCard
            label="Demandas totais"
            value={loading ? "..." : schedules.length}
            subtitle="Agendamentos e solicitações"
            icon={<Calendar className="h-4 w-4 text-amber-600" />}
            href="/portal/demandas"
            loading={loading}
          />
          <MetricSparkCard
            label="Balanço geral em caixa"
            value={
              loading ? "..." : formatCurrency(finStats?.balance ?? 0)
            }
            subtitle="Saldo consolidado disponível"
            icon={<DollarSign className="h-4 w-4 text-emerald-600" />}
            sparkline={balanceSeries}
            sparkColor="#10B981"
            href="/portal/financas"
            loading={loading}
          />
        </div>

        {/* Cash Flow & Recent Demands */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <PortalCard
            title="Fluxo financeiro recente"
            description="Resumo consolidado de entradas e saídas"
            icon={<Activity className="h-4 w-4 text-[#1D4ED8]" />}
            action={
              <Link
                href="/portal/financas"
                className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
              >
                <span>Ver fluxo completo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {loading ? (
              <PortalTableSkeleton rows={4} cols={2} />
            ) : !finStats || finStats.balance === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280]">
                Nenhum lançamento financeiro registrado.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                    <span className="text-[11px] font-medium text-emerald-800 block">
                      Receitas
                    </span>
                    <span className="text-base font-semibold text-emerald-700 tabular-nums mt-0.5 block">
                      {formatCurrency(finStats.totalIncome)}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/70">
                    <span className="text-[11px] font-medium text-rose-800 block">
                      Despesas
                    </span>
                    <span className="text-base font-semibold text-rose-700 tabular-nums mt-0.5 block">
                      {formatCurrency(finStats.totalExpense)}
                    </span>
                  </div>
                </div>

                <MonthlyCashFlowChart
                  monthlyData={monthlyData}
                  loading={false}
                />
              </div>
            )}
          </PortalCard>

          <PortalCard
            title="Demandas recentes"
            description="Últimas solicitações e atendimentos registrados"
            icon={<Calendar className="h-4 w-4 text-[#1D4ED8]" />}
            action={
              <Link
                href="/portal/demandas"
                className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
              >
                <span>Ver todas</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {loading ? (
              <PortalTableSkeleton rows={4} cols={3} />
            ) : recentSchedules.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280]">
                Nenhum agendamento ou demanda registrado.
              </div>
            ) : (
              <div className="divide-y divide-[#F0F1F6]">
                {recentSchedules.map((sched) => (
                  <div
                    key={sched.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="text-sm font-medium text-[#111827] block truncate">
                        {sched.title}
                      </span>
                      <div className="flex items-center gap-2 text-xs text-[#6B7280] mt-0.5">
                        <span>{sched.type}</span>
                        <span>•</span>
                        <span>
                          {sched.date} às {sched.time}
                        </span>
                      </div>
                    </div>
                    <StatusBadge
                      label={sched.status}
                      variant={getScheduleStatusVariant(sched.status)}
                    />
                  </div>
                ))}
              </div>
            )}
          </PortalCard>
        </div>

        {/* Analytics Section */}
        <AdminAnalyticsSection />
      </div>
    );
  }

  // --- Professional Dashboard Render ---
  if (user.role === "PROFESSIONAL") {
    const totalSlots = slots.length;
    const bookedSlots = slots.filter((s) => s.status === "Reservado").length;
    const availableSlots = slots.filter((s) => s.status === "Disponível").length;
    const upcomingBookings = slots.filter(
      (s) => s.status === "Reservado" && s.schedule
    );

    return (
      <div className="space-y-6">
        <PortalPageHeader
          title="Visão geral"
          description={`Gerencie seus horários de ${user.specialty?.toLowerCase() || "atendimento"} e acompanhe consultas agendadas.`}
          breadcrumbs={[{ label: "Portal" }, { label: "Agenda Profissional" }]}
          actions={
            <Link href="/portal/agenda" className={PRIMARY_BTN_CLS}>
              <Calendar className="h-3.5 w-3.5" />
              <span>Gerenciar agenda</span>
            </Link>
          }
        />

        <PortalCard>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-semibold text-[#111827]">
                  Olá, Dr(a). {user.name}
                </h2>
                <StatusBadge
                  label={`Especialidade: ${user.specialty || "Geral"}`}
                  variant="info"
                />
              </div>
              <p className="text-xs text-[#6B7280]">
                {loading
                  ? "Verificando agenda..."
                  : `${bookedSlots} consulta(s) reservada(s) e ${availableSlots} horário(s) disponível(is).`}
              </p>
            </div>
            <Link href="/portal/carteira" className={SECONDARY_BTN_CLS}>
              <CreditCard className="h-3.5 w-3.5" />
              <span>Carteira virtual</span>
            </Link>
          </div>
        </PortalCard>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <MetricSparkCard
            label="Total de horários"
            value={loading ? "..." : totalSlots}
            subtitle="Vagas cadastradas na agenda"
            icon={<Calendar className="h-4 w-4 text-[#1D4ED8]" />}
            href="/portal/agenda"
            loading={loading}
          />
          <MetricSparkCard
            label="Horários reservados"
            value={loading ? "..." : bookedSlots}
            subtitle="Consultas confirmadas por associados"
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
            loading={loading}
          />
          <MetricSparkCard
            label="Horários livres"
            value={loading ? "..." : availableSlots}
            subtitle="Disponíveis para agendamento"
            icon={<Clock className="h-4 w-4 text-amber-600" />}
            loading={loading}
          />
        </div>

        <PortalCard
          title="Consultas e atendimentos reservados"
          description="Associados com atendimento marcado nos seus horários"
          icon={<Clock className="h-4 w-4 text-[#1D4ED8]" />}
        >
          {loading ? (
            <PortalTableSkeleton rows={4} cols={3} />
          ) : upcomingBookings.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6B7280] space-y-3">
              <p>
                Você não possui nenhum horário agendado por associados no
                momento.
              </p>
              <Link href="/portal/agenda" className={PRIMARY_BTN_CLS}>
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Disponibilizar vagas</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F1F6]">
              {upcomingBookings.map((slot) => {
                const schedule = slot.schedule;
                const associate = schedule?.user;
                return (
                  <div
                    key={slot.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col md:flex-row justify-between md:items-center gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          label={user.specialty || "Atendimento"}
                          variant="info"
                          dot={false}
                        />
                        <span className="text-xs text-[#6B7280] font-mono">
                          Matrícula: {associate?.matricula || "N/A"}
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm text-[#111827]">
                        Associado: {associate?.name || "Desconhecido"}
                      </h3>
                      <p className="text-xs text-[#4B5563]">
                        <strong className="text-[#111827]">Assunto:</strong>{" "}
                        {schedule?.title}
                      </p>
                      {schedule?.info && (
                        <p className="text-xs text-[#6B7280] italic bg-[#FAFBFD] px-3 py-2 rounded-lg border border-[#E6E8F0] mt-1.5">
                          &ldquo;{schedule.info}&rdquo;
                        </p>
                      )}
                      {associate?.email && (
                        <p className="text-xs text-[#6B7280] inline-flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          <span>{associate.email}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0">
                      <span className="text-xs text-[#374151] font-medium bg-[#FAFBFD] border border-[#E6E8F0] px-3 py-1.5 rounded-lg">
                        {new Date(slot.date).toLocaleDateString("pt-BR")} às{" "}
                        {slot.time}
                      </span>
                      <StatusBadge label="Confirmado" variant="success" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </PortalCard>
      </div>
    );
  }

  // --- Associate (USER) Dashboard Render ---
  const upcomingSchedules = schedules
    .filter((s) => s.status !== "Cancelado" && s.status !== "Concluído")
    .slice(0, 3);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Visão geral"
        description="Acompanhe suas solicitações, acesse sua carteira funcional digital e gerencie seus dados."
        breadcrumbs={[{ label: "Portal" }, { label: "Visão geral" }]}
        actions={
          <>
            <Link href="/portal/agendamentos" className={SECONDARY_BTN_CLS}>
              <Calendar className="h-3.5 w-3.5" />
              <span>Meus agendamentos</span>
            </Link>
            <Link href="/portal/carteira" className={PRIMARY_BTN_CLS}>
              <CreditCard className="h-3.5 w-3.5" />
              <span>Ver carteira digital</span>
            </Link>
          </>
        }
      />

      {/* Associate Status Summary Strip */}
      <PortalCard>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#111827] truncate">
                Olá, {user.name}
              </h2>
              <StatusBadge
                label={user.status || "Associado Ativo"}
                variant={
                  (user.status || "Ativo").toLowerCase() === "ativo"
                    ? "success"
                    : "warning"
                }
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6B7280]">
              <span>
                Matrícula:{" "}
                <strong className="font-mono text-[#111827]">
                  {user.matricula || "Não cadastrada"}
                </strong>
              </span>
              <span>
                Órgão:{" "}
                <strong className="text-[#111827]">
                  {user.org || "Não cadastrado"}
                </strong>
              </span>
              <span>
                CPF:{" "}
                <strong className="font-mono text-[#111827]">
                  {user.cpf || "Não cadastrado"}
                </strong>
              </span>
            </div>
          </div>

          <Link href="/portal/perfil" className={SECONDARY_BTN_CLS}>
            <User className="h-3.5 w-3.5" />
            <span>Atualizar dados</span>
          </Link>
        </div>
      </PortalCard>

      {/* Profile Snapshot & Upcoming Schedules */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <PortalCard
          title="Dados da filiação"
          icon={<User className="h-4 w-4 text-[#1D4ED8]" />}
          action={
            <Link
              href="/portal/perfil"
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Editar
            </Link>
          }
        >
          <div className="divide-y divide-[#F0F1F6] text-xs">
            <div className="py-2.5 first:pt-0 flex justify-between gap-3">
              <span className="text-[#6B7280]">Nome completo</span>
              <span className="text-[#111827] font-medium text-right">
                {user.name}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <span className="text-[#6B7280]">Matrícula</span>
              <span className="text-[#111827] font-mono font-medium">
                {user.matricula || "Não cadastrada"}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <span className="text-[#6B7280]">CPF</span>
              <span className="text-[#111827] font-mono font-medium">
                {user.cpf || "Não cadastrado"}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-3">
              <span className="text-[#6B7280]">Organização</span>
              <span className="text-[#111827] font-medium text-right">
                {user.org || "Não cadastrada"}
              </span>
            </div>
            <div className="py-2.5 last:pb-0 flex justify-between items-center gap-3">
              <span className="text-[#6B7280]">Status</span>
              <StatusBadge label={user.status || "Ativo"} variant="success" />
            </div>
          </div>
        </PortalCard>

        <PortalCard
          className="lg:col-span-2"
          title="Próximos agendamentos"
          description="Atendimentos jurídicos, de saúde e administrativos em andamento"
          icon={<Clock className="h-4 w-4 text-[#1D4ED8]" />}
          action={
            schedules.length > 0 ? (
              <Link
                href="/portal/agendamentos"
                className="text-xs font-medium text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
              >
                <span>Ver todos</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : undefined
          }
        >
          {loading ? (
            <PortalTableSkeleton rows={3} cols={3} />
          ) : upcomingSchedules.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#6B7280] space-y-3">
              <p>Nenhum agendamento pendente ou reservado no momento.</p>
              <Link href="/portal/agendamentos" className={PRIMARY_BTN_CLS}>
                <PlusCircle className="h-3.5 w-3.5" />
                <span>Solicitar agendamento</span>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#F0F1F6]">
              {upcomingSchedules.map((schedule) => (
                <div
                  key={schedule.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row justify-between sm:items-center gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <StatusBadge
                        label={schedule.type}
                        variant="info"
                        dot={false}
                      />
                    </div>
                    <h3 className="font-medium text-sm text-[#111827]">
                      {schedule.title}
                    </h3>
                    <p className="text-xs text-[#6B7280] mt-0.5">
                      {schedule.info || "Sem observações adicionais."}
                    </p>
                  </div>

                  <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <span className="text-xs text-[#374151] font-medium bg-[#FAFBFD] border border-[#E6E8F0] px-2.5 py-1 rounded-lg">
                      {new Date(schedule.date).toLocaleDateString("pt-BR")} às{" "}
                      {schedule.time}
                    </span>
                    <StatusBadge
                      label={schedule.status}
                      variant={getScheduleStatusVariant(schedule.status)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </PortalCard>
      </div>

      {/* Quick Services List */}
      <PortalCard
        title="Serviços e acessos rápidos"
        description="Explore os recursos disponíveis na sua área de associado"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
          <SettingsRowList>
            <SettingsRow
              icon={<CreditCard className="h-4 w-4 text-[#1D4ED8]" />}
              title="Carteira funcional digital"
              description="Visualize seus dados de filiação, QR Code de validação e versão para impressão."
              href="/portal/carteira"
            />
            <SettingsRow
              icon={<Calendar className="h-4 w-4 text-emerald-600" />}
              title="Solicitações e agendamentos"
              description="Agende assistência jurídica, fisioterapia, enfermaria, psicologia e atendimento."
              href="/portal/agendamentos"
            />
          </SettingsRowList>

          <SettingsRowList>
            <SettingsRow
              icon={<HeartHandshake className="h-4 w-4 text-rose-500" />}
              title="Meus dependentes"
              description="Cadastre cônjuge e filhos e acompanhe a validação documental."
              href="/portal/dependentes"
            />
            <SettingsRow
              icon={<User className="h-4 w-4 text-[#4B5563]" />}
              title="Atualização cadastral e segurança"
              description="Atualize foto, dados de contato, notificações Push e senha de acesso."
              href="/portal/perfil"
            />
          </SettingsRowList>
        </div>
      </PortalCard>
    </div>
  );
}
