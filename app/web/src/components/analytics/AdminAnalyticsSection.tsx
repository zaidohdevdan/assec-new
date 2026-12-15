"use client";

import * as React from "react";
import {
  Users,
  UserCheck,
  UserX,
  Eye,
  TrendingUp,
  Smartphone,
  Monitor,
  Tablet,
  RefreshCw,
  Layers,
  Filter,
  ArrowRight,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import {
  PortalCard,
  MetricSparkCard,
  StatusBadge,
  PortalTableSkeleton,
} from "@/components/portal/ui";

interface TimelineItem {
  date: string;
  logged: number;
  anonymous: number;
  total: number;
}

interface TopPageItem {
  path: string;
  total: number;
  logged: number;
  anonymous: number;
}

interface AnalyticsStats {
  period: string;
  totalVisits: number;
  loggedVisits: number;
  anonymousVisits: number;
  uniqueVisitorsEstimate: number;
  uniqueLoggedUsers: number;
  timeline: TimelineItem[];
  topPages: TopPageItem[];
  deviceBreakdown: {
    mobile: number;
    desktop: number;
    tablet: number;
    other: number;
  };
}

interface FunnelStage {
  key: "visitors" | "interest" | "preRegistrations" | "converted";
  label: string;
  description: string;
  count: number;
  stepConversionRate: number;
  overallConversionRate: number;
}

interface FunnelStats {
  period: string;
  stages: FunnelStage[];
  breakdown: {
    formPreAssociations: number;
    campaignPreRegistrations: number;
    convertedCampaignLeads: number;
    newAssociateUsers: number;
  };
  campaigns: Array<{
    id: string;
    name: string;
    slug: string;
    total: number;
    converted: number;
    conversionRate: number;
  }>;
}

const PERIODS = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7 dias" },
  { key: "30d", label: "30 dias" },
  { key: "90d", label: "90 dias" },
];

export function AdminAnalyticsSection() {
  const [period, setPeriod] = React.useState("30d");
  const [stats, setStats] = React.useState<AnalyticsStats | null>(null);
  const [funnel, setFunnel] = React.useState<FunnelStats | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [hoveredDay, setHoveredDay] = React.useState<TimelineItem | null>(null);

  const fetchStats = React.useCallback(async (selectedPeriod: string) => {
    setLoading(true);
    try {
      const [statsRes, funnelRes] = await Promise.all([
        apiFetch(`/analytics/stats?period=${selectedPeriod}`),
        apiFetch(`/analytics/funnel?period=${selectedPeriod}`),
      ]);
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (funnelRes.ok) {
        const funnelData = await funnelRes.json();
        setFunnel(funnelData);
      }
    } catch (err) {
      console.error("Erro ao carregar estatísticas de analytics:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchStats(period);
  }, [period, fetchStats]);

  const loggedPct =
    stats && stats.totalVisits > 0
      ? Math.round((stats.loggedVisits / stats.totalVisits) * 100)
      : 0;

  const anonPct =
    stats && stats.totalVisits > 0
      ? Math.round((stats.anonymousVisits / stats.totalVisits) * 100)
      : 0;

  const timelineTotals = React.useMemo(
    () => (stats?.timeline ?? []).map((d) => d.total),
    [stats]
  );
  const timelineLogged = React.useMemo(
    () => (stats?.timeline ?? []).map((d) => d.logged),
    [stats]
  );
  const timelineAnon = React.useMemo(
    () => (stats?.timeline ?? []).map((d) => d.anonymous),
    [stats]
  );

  const maxDayTotal = React.useMemo(() => {
    if (!stats || !stats.timeline.length) return 1;
    const max = Math.max(...stats.timeline.map((d) => d.total));
    return max > 0 ? max : 1;
  }, [stats]);

  const maxPageVisits = React.useMemo(() => {
    if (!stats || !stats.topPages.length) return 1;
    const max = Math.max(...stats.topPages.map((p) => p.total));
    return max > 0 ? max : 1;
  }, [stats]);

  return (
    <div className="space-y-5">
      {/* Controls Bar */}
      <PortalCard bodyClassName="px-5 py-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-[#EFF4FF] border border-[#BFDBFE]/70 text-[#1D4ED8] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111827] truncate">
                Tráfego e conversão no portal
              </h2>
              <p className="text-xs text-[#6B7280] truncate">
                Comparativo entre usuários logados, visitantes públicos e funil
                de filiação
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="inline-flex bg-[#F5F6FA] p-1 rounded-lg border border-[#E6E8F0]">
              {PERIODS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPeriod(p.key)}
                  className={`px-3 py-1 text-xs rounded-md transition-all ${
                    period === p.key
                      ? "bg-white text-[#111827] font-semibold shadow-sm"
                      : "text-[#6B7280] font-medium hover:text-[#111827]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fetchStats(period)}
              disabled={loading}
              aria-label="Atualizar dados de tráfego"
              title="Atualizar dados agora"
              className="h-8 w-8 rounded-lg bg-white hover:bg-[#F5F6FA] border border-[#D8DCE6] text-[#4B5563] hover:text-[#111827] flex items-center justify-center transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>
      </PortalCard>

      {/* KPI Sparkline Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricSparkCard
          label="Total de visitas"
          value={loading ? "..." : (stats?.totalVisits ?? 0).toLocaleString("pt-BR")}
          subtitle="Visualizações no período"
          icon={<Eye className="w-4 h-4" />}
          sparkline={timelineTotals}
          sparkColor="#1D4ED8"
          loading={loading}
        />

        <MetricSparkCard
          label="Usuários logados"
          value={
            loading ? "..." : (stats?.loggedVisits ?? 0).toLocaleString("pt-BR")
          }
          badge={`${loggedPct}%`}
          badgeVariant="success"
          subtitle={`${stats?.uniqueLoggedUsers ?? 0} associados distintos`}
          icon={<UserCheck className="w-4 h-4 text-emerald-600" />}
          sparkline={timelineLogged}
          sparkColor="#10B981"
          loading={loading}
        />

        <MetricSparkCard
          label="Visitantes não logados"
          value={
            loading
              ? "..."
              : (stats?.anonymousVisits ?? 0).toLocaleString("pt-BR")
          }
          badge={`${anonPct}%`}
          badgeVariant="info"
          subtitle="Público externo e deslogados"
          icon={<UserX className="w-4 h-4 text-[#3B82F6]" />}
          sparkline={timelineAnon}
          sparkColor="#3B82F6"
          loading={loading}
        />

        <MetricSparkCard
          label="Visitantes únicos (est.)"
          value={
            loading
              ? "..."
              : (stats?.uniqueVisitorsEstimate ?? 0).toLocaleString("pt-BR")
          }
          subtitle="Hash rotativo anônimo (LGPD)"
          icon={<Users className="w-4 h-4 text-indigo-600" />}
          sparkline={timelineTotals}
          sparkColor="#6366F1"
          loading={loading}
        />
      </div>

      {/* Main Charts & Devices Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <PortalCard
          className="lg:col-span-2 flex flex-col justify-between"
          title="Evolução temporal de acessos"
          description="Comparação diária entre visitas autenticadas e anônimas"
          icon={<TrendingUp className="w-4 h-4 text-[#1D4ED8]" />}
          action={
            <div className="flex items-center gap-4 text-xs font-medium text-[#4B5563]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                Logados
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" />
                Não logados
              </span>
            </div>
          }
        >
          <div>
            {/* Hover Inspector */}
            <div className="h-7 mb-2 flex items-center">
              {hoveredDay ? (
                <div className="text-xs font-medium text-[#111827] bg-[#FAFBFD] px-3 py-1 rounded-lg border border-[#E6E8F0] inline-flex items-center gap-3">
                  <span className="font-semibold text-[#6B7280]">
                    {new Date(hoveredDay.date + "T00:00:00").toLocaleDateString(
                      "pt-BR",
                      { day: "2-digit", month: "short" }
                    )}
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    Logados: {hoveredDay.logged}
                  </span>
                  <span className="text-blue-700 font-semibold">
                    Anônimos: {hoveredDay.anonymous}
                  </span>
                  <span className="font-semibold text-[#111827]">
                    Total: {hoveredDay.total}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-[#6B7280]">
                  Passe o mouse sobre as barras para inspecionar cada dia.
                </span>
              )}
            </div>

            {loading ? (
              <PortalTableSkeleton rows={4} cols={4} />
            ) : (
              <>
                <div className="relative h-48 w-full pt-4 border-b border-[#E6E8F0] flex items-end gap-1.5 sm:gap-2">
                  {stats?.timeline && stats.timeline.length > 0 ? (
                    stats.timeline.map((day) => {
                      const loggedHeight =
                        day.total > 0
                          ? Math.round((day.logged / maxDayTotal) * 140)
                          : 0;
                      const anonHeight =
                        day.total > 0
                          ? Math.round((day.anonymous / maxDayTotal) * 140)
                          : 0;

                      return (
                        <div
                          key={day.date}
                          onMouseEnter={() => setHoveredDay(day)}
                          onMouseLeave={() => setHoveredDay(null)}
                          className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                        >
                          <div className="w-full max-w-[20px] flex flex-col justify-end rounded-t overflow-hidden bg-[#F3F4F8] group-hover:brightness-95 transition-all">
                            {anonHeight > 0 && (
                              <div
                                style={{ height: `${anonHeight}px` }}
                                className="w-full bg-blue-500/85 group-hover:bg-blue-600 transition-all"
                              />
                            )}
                            {loggedHeight > 0 && (
                              <div
                                style={{ height: `${loggedHeight}px` }}
                                className="w-full bg-emerald-500/85 group-hover:bg-emerald-600 transition-all"
                              />
                            )}
                            {day.total === 0 && (
                              <div className="w-full h-1 bg-[#E6E8F0]" />
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-[#6B7280]">
                      Nenhum registro no período selecionado.
                    </div>
                  )}
                </div>

                <div className="flex justify-between text-[11px] text-[#6B7280] mt-2 font-mono">
                  {stats?.timeline && stats.timeline.length > 0 && (
                    <>
                      <span>
                        {new Date(
                          stats.timeline[0].date + "T00:00:00"
                        ).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                      <span>
                        {new Date(
                          stats.timeline[Math.floor(stats.timeline.length / 2)]
                            .date + "T00:00:00"
                        ).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                      <span>
                        {new Date(
                          stats.timeline[stats.timeline.length - 1].date +
                            "T00:00:00"
                        ).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </PortalCard>

        <PortalCard
          title="Dispositivos dos usuários"
          description="Distribuição de telas entre os acessos"
          icon={<Layers className="w-4 h-4 text-[#1D4ED8]" />}
        >
          <div className="flex flex-col justify-between h-full gap-5">
            <div className="space-y-4">
              {/* Mobile */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span className="flex items-center gap-1.5 text-[#111827]">
                    <Smartphone className="w-3.5 h-3.5 text-blue-600" />
                    Smartphones (Mobile)
                  </span>
                  <span className="text-[#6B7280] font-mono tabular-nums">
                    {stats?.deviceBreakdown?.mobile || 0}
                  </span>
                </div>
                <div className="w-full bg-[#F3F4F8] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-blue-500 h-full rounded-full transition-all"
                    style={{
                      width: `${
                        stats && stats.totalVisits > 0
                          ? Math.round(
                              (stats.deviceBreakdown.mobile /
                                stats.totalVisits) *
                                100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Desktop */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span className="flex items-center gap-1.5 text-[#111827]">
                    <Monitor className="w-3.5 h-3.5 text-emerald-600" />
                    Computadores (Desktop)
                  </span>
                  <span className="text-[#6B7280] font-mono tabular-nums">
                    {stats?.deviceBreakdown?.desktop || 0}
                  </span>
                </div>
                <div className="w-full bg-[#F3F4F8] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all"
                    style={{
                      width: `${
                        stats && stats.totalVisits > 0
                          ? Math.round(
                              (stats.deviceBreakdown.desktop /
                                stats.totalVisits) *
                                100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Tablet */}
              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span className="flex items-center gap-1.5 text-[#111827]">
                    <Tablet className="w-3.5 h-3.5 text-indigo-600" />
                    Tablets
                  </span>
                  <span className="text-[#6B7280] font-mono tabular-nums">
                    {stats?.deviceBreakdown?.tablet || 0}
                  </span>
                </div>
                <div className="w-full bg-[#F3F4F8] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-indigo-500 h-full rounded-full transition-all"
                    style={{
                      width: `${
                        stats && stats.totalVisits > 0
                          ? Math.round(
                              (stats.deviceBreakdown.tablet /
                                stats.totalVisits) *
                                100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0] text-xs text-[#6B7280] leading-relaxed">
              <span className="font-semibold text-[#111827] block mb-0.5">
                Conformidade LGPD
              </span>
              Endereços IP são convertidos em hashes rotativos e sessões
              anônimas não identificam visitantes.
            </div>
          </div>
        </PortalCard>
      </div>

      {/* Top Visited Pages Table */}
      <PortalCard
        title="Páginas mais acessadas"
        description="Ranking de rotas com proporção entre visitantes logados e públicos"
      >
        {loading ? (
          <PortalTableSkeleton rows={5} cols={4} />
        ) : stats?.topPages && stats.topPages.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  <th className="pb-3 pl-2">Página / Rota</th>
                  <th className="pb-3 text-center">Logados</th>
                  <th className="pb-3 text-center">Não logados</th>
                  <th className="pb-3 text-right pr-2">Total de visitas</th>
                  <th className="pb-3 pl-4 min-w-[140px]">Distribuição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {stats.topPages.map((page, idx) => {
                  const loggedBarPct =
                    page.total > 0
                      ? Math.round((page.logged / page.total) * 100)
                      : 0;

                  return (
                    <tr
                      key={page.path}
                      className="hover:bg-[#F8F9FC] transition-colors"
                    >
                      <td className="py-3 pl-2 font-mono font-medium text-[#111827] flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#F5F6FA] border border-[#E6E8F0] flex items-center justify-center text-[10px] font-semibold text-[#6B7280] shrink-0">
                          {idx + 1}
                        </span>
                        <span
                          className="truncate max-w-xs sm:max-w-md"
                          title={page.path}
                        >
                          {page.path === "/" ? "/ (Início)" : page.path}
                        </span>
                      </td>

                      <td className="py-3 text-center font-semibold text-emerald-700 tabular-nums">
                        {page.logged.toLocaleString("pt-BR")}
                      </td>

                      <td className="py-3 text-center font-semibold text-blue-700 tabular-nums">
                        {page.anonymous.toLocaleString("pt-BR")}
                      </td>

                      <td className="py-3 text-right pr-2 font-semibold text-[#111827] tabular-nums">
                        {page.total.toLocaleString("pt-BR")}
                      </td>

                      <td className="py-3 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-blue-100 rounded-full h-2 overflow-hidden flex">
                            <div
                              style={{ width: `${loggedBarPct}%` }}
                              className="bg-emerald-500 h-full"
                              title={`Logados: ${loggedBarPct}%`}
                            />
                            <div
                              style={{ width: `${100 - loggedBarPct}%` }}
                              className="bg-blue-500 h-full"
                              title={`Anônimos: ${100 - loggedBarPct}%`}
                            />
                          </div>
                          <span className="text-[11px] text-[#6B7280] font-mono w-9 text-right tabular-nums">
                            {Math.round((page.total / maxPageVisits) * 100)}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-8 text-xs text-[#6B7280]">
            Nenhuma página registrada no período.
          </div>
        )}
      </PortalCard>

      {/* Conversion Funnel Section */}
      {funnel && (
        <PortalCard
          title="Funil de conversão de associados"
          description="Jornada completa no período selecionado: visitantes → interesse → pré-associações → associados convertidos"
          icon={<Filter className="w-4 h-4 text-[#1D4ED8]" />}
          action={
            funnel.stages.length === 4 ? (
              <StatusBadge
                label={`Conversão geral: ${funnel.stages[3].overallConversionRate}%`}
                variant="success"
              />
            ) : undefined
          }
        >
          <div className="space-y-5">
            {/* 4 Visual Stages */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {funnel.stages.map((stage, idx) => {
                const barColors = [
                  "bg-blue-500",
                  "bg-indigo-500",
                  "bg-amber-500",
                  "bg-emerald-500",
                ];
                const maxCount = Math.max(1, funnel.stages[0]?.count ?? 1);
                const barPct =
                  stage.count > 0
                    ? Math.max(
                        8,
                        Math.min(100, Math.round((stage.count / maxCount) * 100))
                      )
                    : 0;

                return (
                  <div
                    key={stage.key}
                    className="p-4 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-[11px] font-medium text-[#6B7280]">
                          Etapa {idx + 1}
                        </span>
                        {idx > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border border-[#E6E8F0] text-[#374151]">
                            <ArrowRight className="w-2.5 h-2.5 text-emerald-600" />
                            {stage.stepConversionRate}% etapa
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-[#111827]">
                        {stage.label}
                      </h4>
                      <p className="text-xs text-[#6B7280] mt-0.5 leading-snug">
                        {stage.description}
                      </p>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-semibold text-[#111827] tabular-nums">
                          {stage.count.toLocaleString("pt-BR")}
                        </span>
                        <span className="text-xs font-medium text-[#6B7280]">
                          {stage.overallConversionRate}% do total
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#ECEEF4] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${barColors[idx]}`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Source Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0]">
                <span className="text-xs text-[#6B7280] block">
                  Formulário portal
                </span>
                <strong className="text-base font-semibold text-[#111827] tabular-nums mt-0.5 block">
                  {funnel.breakdown.formPreAssociations.toLocaleString("pt-BR")}
                </strong>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0]">
                <span className="text-xs text-[#6B7280] block">
                  Leads de campanhas
                </span>
                <strong className="text-base font-semibold text-[#111827] tabular-nums mt-0.5 block">
                  {funnel.breakdown.campaignPreRegistrations.toLocaleString(
                    "pt-BR"
                  )}
                </strong>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0]">
                <span className="text-xs text-[#6B7280] block">
                  Leads convertidos
                </span>
                <strong className="text-base font-semibold text-emerald-700 tabular-nums mt-0.5 block">
                  {funnel.breakdown.convertedCampaignLeads.toLocaleString(
                    "pt-BR"
                  )}
                </strong>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0]">
                <span className="text-xs text-[#6B7280] block">
                  Novos associados (contas)
                </span>
                <strong className="text-base font-semibold text-emerald-700 tabular-nums mt-0.5 block">
                  {funnel.breakdown.newAssociateUsers.toLocaleString("pt-BR")}
                </strong>
              </div>
            </div>

            {/* Campaign Performance */}
            {funnel.campaigns.length > 0 && (
              <div className="pt-4 border-t border-[#F0F1F6]">
                <h4 className="text-xs font-semibold text-[#4B5563] mb-3">
                  Desempenho por campanha no período
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                        <th className="pb-2.5">Campanha</th>
                        <th className="pb-2.5 text-center">Pré-cadastros</th>
                        <th className="pb-2.5 text-center">Convertidos</th>
                        <th className="pb-2.5 text-right">Taxa de conversão</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F1F6]">
                      {funnel.campaigns.map((camp) => (
                        <tr
                          key={camp.id}
                          className="hover:bg-[#F8F9FC] transition-colors"
                        >
                          <td className="py-2.5 font-medium text-[#111827]">
                            {camp.name}
                            <span className="ml-2 text-[11px] font-mono text-[#6B7280]">
                              /campanha/{camp.slug}
                            </span>
                          </td>
                          <td className="py-2.5 text-center font-semibold text-[#111827] tabular-nums">
                            {camp.total}
                          </td>
                          <td className="py-2.5 text-center font-semibold text-emerald-700 tabular-nums">
                            {camp.converted}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-[#111827] tabular-nums">
                            {camp.conversionRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </PortalCard>
      )}
    </div>
  );
}
