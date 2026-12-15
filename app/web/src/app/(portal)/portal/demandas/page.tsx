"use client";

import * as React from "react";
import { apiFetch } from "@/lib/api";
import { usePortalUser } from "../../PortalUserContext";
import {
  Calendar,
  Search,
  CheckCircle,
  XCircle,
  Clock,
} from "lucide-react";
import {
  PortalPageHeader,
  PortalCard,
  MetricSparkCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
  type StatusBadgeVariant,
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
  user: {
    id: string;
    name: string;
    email: string;
    matricula?: string;
  };
  slot?: {
    professional?: {
      name: string;
      specialty: string;
    };
  };
}

export default function DemandasPage() {
  const { user } = usePortalUser();
  const [schedules, setSchedules] = React.useState<ScheduleItem[]>([]);
  const [loading, setLoading] = React.useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("Todos");
  const [statusFilter, setStatusFilter] = React.useState("Todos");

  React.useEffect(() => {
    if (user) {
      void loadSchedules();
    }
  }, [user]);

  const loadSchedules = async () => {
    try {
      setLoading(true);
      const res = await apiFetch("/schedules/admin/list");
      if (res.ok) {
        const data = await res.json();
        setSchedules(data);
      }
    } catch (err) {
      console.error("Error loading schedules:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!user) {
    return null;
  }

  const isAdmin = user.role === "ADMIN";
  const isPresident = user.role === "PRESIDENT";

  if (!isAdmin && !isPresident) {
    return (
      <div className="p-8 text-center text-rose-600 font-semibold">
        Acesso negado. Esta página é exclusiva para a administração e diretoria.
      </div>
    );
  }

  // Categories list extracted from schedules dynamically
  const types = ["Todos", ...Array.from(new Set(schedules.map((s) => s.type)))];

  // Filtering logic
  const filteredSchedules = schedules.filter((sched) => {
    const matchesSearch = 
      sched.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sched.user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (sched.user.matricula && sched.user.matricula.toLowerCase().includes(searchTerm.toLowerCase()));
    
    const matchesType = typeFilter === "Todos" || sched.type === typeFilter;
    const matchesStatus = statusFilter === "Todos" || sched.status === statusFilter;

    return matchesSearch && matchesType && matchesStatus;
  });

  const total = schedules.length;
  const active = schedules.filter(s => s.status === "Agendado" || s.status === "Confirmado").length;
  const completed = schedules.filter(s => s.status === "Concluído").length;
  const cancelled = schedules.filter(s => s.status === "Cancelado").length;

  const getStatusVariant = (status: string): StatusBadgeVariant => {
    if (status === "Confirmado" || status === "Concluído" || status === "Agendado") {
      return "success";
    }
    if (status === "Cancelado") return "danger";
    return "warning";
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Relatório de demandas"
        description="Acompanhe todos os agendamentos de pousadas, consultas jurídicas e demais serviços solicitados pelos associados."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Relatório de demandas" },
        ]}
      />

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricSparkCard
          label="Total geral"
          value={loading ? "..." : total}
          subtitle="Demandas registradas"
          icon={<Calendar className="h-4 w-4 text-[#1D4ED8]" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Ativas / pendentes"
          value={loading ? "..." : active}
          subtitle="Agendadas ou confirmadas"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Concluídas"
          value={loading ? "..." : completed}
          subtitle="Atendimentos finalizados"
          icon={<CheckCircle className="h-4 w-4 text-emerald-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Canceladas"
          value={loading ? "..." : cancelled}
          subtitle="Solicitações canceladas"
          icon={<XCircle className="h-4 w-4 text-rose-600" />}
          loading={loading}
        />
      </div>

      {/* Filter Options & List */}
      <PortalCard
        title="Solicitações e agendamentos"
        description={`${filteredSchedules.length} registro(s) encontrado(s)`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-5 mb-5 border-b border-[#F0F1F6]">
          <div className="relative flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por associado, matrícula ou serviço..."
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className={PORTAL_SELECT_CLS}
          >
            <option value="Todos">Todos os serviços</option>
            {types
              .filter((t) => t !== "Todos")
              .map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={PORTAL_SELECT_CLS}
          >
            <option value="Todos">Todos os status</option>
            <option value="Agendado">Agendado</option>
            <option value="Confirmado">Confirmado</option>
            <option value="Concluído">Concluído</option>
            <option value="Cancelado">Cancelado</option>
          </select>
        </div>

        {loading ? (
          <PortalTableSkeleton rows={6} cols={5} />
        ) : filteredSchedules.length === 0 ? (
          <div className="text-center py-10 text-[#6B7280] text-sm">
            Nenhuma demanda atende aos filtros de busca aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  <th className="pb-3 pr-4">Demanda / serviço</th>
                  <th className="pb-3 px-3">Tipo</th>
                  <th className="pb-3 px-3">Associado</th>
                  <th className="pb-3 px-3">Atendimento</th>
                  <th className="pb-3 px-3">Data / hora</th>
                  <th className="pb-3 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {filteredSchedules.map((sched) => (
                  <tr
                    key={sched.id}
                    className="hover:bg-[#F8F9FC] transition-colors"
                  >
                    <td className="py-3.5 pr-4 font-medium text-sm text-[#111827]">
                      {sched.title}
                      {sched.info && (
                        <span className="block text-xs font-normal text-[#6B7280] mt-0.5">
                          {sched.info}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <StatusBadge label={sched.type} variant="info" dot={false} />
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex flex-col">
                        <span className="font-medium text-[#111827]">
                          {sched.user.name}
                        </span>
                        <span className="text-xs text-[#6B7280]">
                          {sched.user.email}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-[#4B5563]">
                      {sched.slot?.professional ? (
                        <div className="flex flex-col">
                          <span className="font-medium text-[#111827]">
                            {sched.slot.professional.name}
                          </span>
                          <span className="text-xs text-[#6B7280]">
                            {sched.slot.professional.specialty}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#6B7280]">
                          Auto-atendimento / Lazer
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-[#4B5563] whitespace-nowrap">
                      {sched.date} às {sched.time}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <StatusBadge
                        label={sched.status}
                        variant={getStatusVariant(sched.status)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PortalCard>
    </div>
  );
}
