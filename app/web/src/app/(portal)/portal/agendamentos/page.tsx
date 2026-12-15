"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "sonner";
import {
  Calendar,
  PlusCircle,
  Clock,
  AlertCircle,
  X,
  Trash2,
  Loader2,
  Eye,
  Search,
  CheckCircle2,
  XCircle,
  History,
  ChevronLeft,
  ChevronRight,
  UserCheck,
  Mail,
  FileText,
  CalendarPlus,
  Download,
  Bell,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type {
  PaginatedSchedulesResponse,
  Schedule,
  ScheduleSlot,
  ScheduleSummary,
} from "@/lib/types";
import {
  buildGoogleCalendarUrl,
  downloadScheduleIcs,
  formatDateString,
  formatDateTimeBr,
  formatProfessionalName,
  getScheduleStatusDescription,
  getScheduleStatusVariant,
  isSlotPastClient,
} from "@/lib/schedule-utils";
import {
  PortalPageHeader,
  PortalCard,
  MetricSparkCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

const scheduleSchema = z.object({
  type: z.string().min(1, "Selecione o tipo de agendamento"),
  title: z.string().min(1, "Selecione a finalidade do agendamento"),
  customTitle: z.string().optional(),
  slotId: z.string().min(1, "Selecione uma vaga disponível"),
  info: z.string().max(1000, "Máximo de 1000 caracteres").optional(),
});

type ScheduleFormData = z.infer<typeof scheduleSchema>;

const PAGE_SIZE = 10;

const EMPTY_SUMMARY: ScheduleSummary = {
  total: 0,
  upcoming: 0,
  completed: 0,
  expired: 0,
  cancelled: 0,
  noShow: 0,
};

export default function AgendamentosPage() {
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  const [schedules, setSchedules] = React.useState<Schedule[]>([]);
  const [summary, setSummary] = React.useState<ScheduleSummary>(EMPTY_SUMMARY);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalFiltered, setTotalFiltered] = React.useState(0);

  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [selectedSchedule, setSelectedSchedule] = React.useState<Schedule | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);

  const [availableSlots, setAvailableSlots] = React.useState<ScheduleSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);

  const [statusFilter, setStatusFilter] = React.useState<string>("Todos");
  const [typeFilter, setTypeFilter] = React.useState<string>("Todos");
  const [searchInput, setSearchInput] = React.useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = React.useState<string>("");

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedSchedule(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<ScheduleFormData>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: {
      type: "Assistência Jurídica",
      title: "Primeira Consulta",
      customTitle: "",
      slotId: "",
      info: "",
    },
  });

  const selectedType = watch("type");
  const selectedTitle = watch("title");

  React.useEffect(() => {
    if (!selectedType || !modalOpen) return;

    const fetchAvailableSlots = async () => {
      setLoadingSlots(true);
      try {
        const res = await apiFetch(
          `/slots?type=${encodeURIComponent(selectedType)}`,
        );
        if (res.ok) {
          const data: ScheduleSlot[] = await res.json();
          const validSlots = data.filter((s) => !isSlotPastClient(s.date, s.time));
          setAvailableSlots(validSlots);
          setValue("slotId", validSlots.length > 0 ? validSlots[0].id : "");
        }
      } catch (err) {
        console.error("Error fetching slots:", err);
      } finally {
        setLoadingSlots(false);
      }
    };

    void fetchAvailableSlots();
  }, [selectedType, modalOpen, setValue]);

  const fetchSchedules = React.useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        paginated: "true",
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (statusFilter !== "Todos") params.set("status", statusFilter);
      if (typeFilter !== "Todos") params.set("type", typeFilter);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await apiFetch(`/schedules?${params.toString()}`);
      if (res.ok) {
        const data: PaginatedSchedulesResponse | Schedule[] = await res.json();
        if (Array.isArray(data)) {
          setSchedules(data);
          setTotalFiltered(data.length);
          setTotalPages(1);
        } else {
          setSchedules(data.items);
          setSummary(data.summary);
          setTotalFiltered(data.meta.total);
          setTotalPages(data.meta.totalPages);
          if (data.meta.page !== page) {
            setPage(data.meta.page);
          }
        }
      } else {
        toast.error("Não foi possível carregar seus agendamentos.");
      }
    } catch (err) {
      console.error("Error fetching schedules:", err);
      toast.error("Erro de conexão ao carregar agendamentos.");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, typeFilter, debouncedSearch]);

  React.useEffect(() => {
    void fetchSchedules();
  }, [fetchSchedules]);

  const onSubmit = async (data: ScheduleFormData) => {
    setSubmitError(null);
    setActionLoading("submitting");

    const finalTitle =
      data.title === "Outros" && data.customTitle?.trim()
        ? `Outros (${data.customTitle.trim()})`
        : data.title;

    try {
      const res = await apiFetch("/schedules", {
        method: "POST",
        body: JSON.stringify({
          slotId: data.slotId,
          title: finalTitle,
          info: data.info?.trim() || undefined,
        }),
      });

      if (res.ok) {
        toast.success("Agendamento confirmado com sucesso!");
        setModalOpen(false);
        reset();
        setPage(1);
        await fetchSchedules();
      } else {
        const errData = await res.json().catch(() => ({}));
        setSubmitError(
          errData?.message ?? "Ocorreu um erro ao processar o agendamento.",
        );
      }
    } catch (err) {
      console.error("Error making schedule request:", err);
      setSubmitError(
        "Erro de conexão. Verifique se o servidor do backend está ativo.",
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelSchedule = async (schedule: Schedule) => {
    if (!schedule.canCancel) return;

    const ok = await confirm({
      title: "Cancelar agendamento?",
      subtitle: `${schedule.title} — ${formatDateString(schedule.date)} às ${schedule.time}`,
      description:
        "Ao cancelar, a vaga será liberada na agenda do profissional. Deseja continuar?",
      confirmLabel: "Confirmar cancelamento",
    });
    if (!ok) return;

    setActionLoading(schedule.id);
    try {
      const res = await apiFetch(`/schedules/${schedule.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: "Cancelado" }),
      });

      if (res.ok) {
        toast.success("Agendamento cancelado com sucesso.");
        if (selectedSchedule?.id === schedule.id) {
          setSelectedSchedule(null);
        }
        await fetchSchedules();
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData?.message ?? "Erro ao cancelar o agendamento.");
      }
    } catch (err) {
      console.error("Error cancelling schedule:", err);
      toast.error("Erro ao conectar ao servidor.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleClearFilters = () => {
    setStatusFilter("Todos");
    setTypeFilter("Todos");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const hasActiveFilters =
    statusFilter !== "Todos" || typeFilter !== "Todos" || debouncedSearch !== "";

  const startItem = totalFiltered === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(page * PAGE_SIZE, totalFiltered);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Meus agendamentos"
        description="Solicite assistência jurídica, fisioterapia, enfermaria, psicologia ou atendimentos administrativos."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Meus agendamentos" },
        ]}
        actions={
          <button
            type="button"
            onClick={() => {
              setSubmitError(null);
              setModalOpen(true);
            }}
            className={PORTAL_PRIMARY_BTN}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Solicitar agendamento</span>
          </button>
        }
      />

      {/* Status Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricSparkCard
          label="Próximos"
          value={loading && summary.total === 0 ? "..." : summary.upcoming}
          subtitle="Horários confirmados"
          icon={<Calendar className="h-4 w-4 text-emerald-600" />}
          loading={loading && summary.total === 0}
        />
        <MetricSparkCard
          label="Realizados"
          value={loading && summary.total === 0 ? "..." : summary.completed}
          subtitle="Atendimentos concluídos"
          icon={<CheckCircle2 className="h-4 w-4 text-[#1D4ED8]" />}
          loading={loading && summary.total === 0}
        />
        <MetricSparkCard
          label="Expirados"
          value={loading && summary.total === 0 ? "..." : summary.expired}
          subtitle="Datas já encerradas"
          icon={<History className="h-4 w-4 text-[#6B7280]" />}
          loading={loading && summary.total === 0}
        />
        <MetricSparkCard
          label="Cancelados"
          value={loading && summary.total === 0 ? "..." : summary.cancelled}
          subtitle="Solicitações canceladas"
          icon={<XCircle className="h-4 w-4 text-rose-600" />}
          loading={loading && summary.total === 0}
        />
      </div>

      {/* Main Table Card */}
      <PortalCard
        title="Histórico de solicitações"
        description={
          loading
            ? "Carregando..."
            : totalFiltered === 0
            ? "Nenhum agendamento exibido"
            : `Mostrando ${startItem}–${endItem} de ${totalFiltered} agendamento(s) (total geral: ${summary.total})`
        }
      >
        {(summary.total > 0 || hasActiveFilters) && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pb-5 mb-5 border-b border-[#F0F1F6] items-end">
            <div className="md:col-span-5">
              <label htmlFor="schedule-search" className={PORTAL_LABEL_CLS}>
                Buscar solicitação
              </label>
              <div className="relative flex items-center">
                <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
                <input
                  id="schedule-search"
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Busque por título, profissional ou observação..."
                  className={`${PORTAL_INPUT_CLS} pl-9`}
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="status-filter" className={PORTAL_LABEL_CLS}>
                Filtrar por status
              </label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className={PORTAL_SELECT_CLS}
              >
                <option value="Todos">Todos os status</option>
                <option value="Agendado">Agendado (Próximo)</option>
                <option value="Realizado">Realizado</option>
                <option value="Expirado">Expirado</option>
                <option value="Não compareceu">Não compareceu</option>
                <option value="Cancelado">Cancelado</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="type-filter" className={PORTAL_LABEL_CLS}>
                Filtrar por especialidade
              </label>
              <select
                id="type-filter"
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(1);
                }}
                className={PORTAL_SELECT_CLS}
              >
                <option value="Todos">Todas</option>
                <option value="Assistência Jurídica">Assistência Jurídica</option>
                <option value="Fisioterapia">Fisioterapia</option>
                <option value="Enfermaria">Enfermaria</option>
                <option value="Psicologia">Psicologia</option>
                <option value="Administrativo">Administrativo</option>
              </select>
            </div>

            {hasActiveFilters && (
              <div className="md:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className={`${PORTAL_SECONDARY_BTN} w-full md:w-auto px-3`}
                  title="Limpar filtros"
                >
                  Limpar
                </button>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <PortalTableSkeleton rows={5} cols={6} />
        ) : summary.total === 0 && !hasActiveFilters ? (
          <div className="text-center py-12 text-[#6B7280] space-y-3">
            <Calendar className="h-10 w-10 text-[#D1D5DB] mx-auto" />
            <p className="font-semibold text-base text-[#111827]">
              Nenhum agendamento encontrado
            </p>
            <p className="text-xs sm:text-sm max-w-sm mx-auto">
              Você ainda não fez nenhuma solicitação de agendamento. Clique em
              &ldquo;Solicitar agendamento&rdquo; para iniciar.
            </p>
          </div>
        ) : schedules.length === 0 ? (
          <div className="text-center py-12 text-[#6B7280] text-sm space-y-3">
            <p>Nenhum agendamento corresponde aos filtros selecionados.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className={PORTAL_SECONDARY_BTN}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                    <th className="pb-3 pr-4">Tipo & profissional</th>
                    <th className="pb-3 px-4">Título / finalidade</th>
                    <th className="pb-3 px-4">Data e hora</th>
                    <th className="pb-3 px-4">Observações</th>
                    <th className="pb-3 px-4">Status</th>
                    <th className="pb-3 pl-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F1F6]">
                  {schedules.map((schedule) => {
                    const profDisplayName = formatProfessionalName(
                      schedule.professionalName ??
                        schedule.slot?.professional?.name,
                    );

                    return (
                      <tr
                        key={schedule.id}
                        className="text-[#111827] hover:bg-[#F8F9FC] transition-colors"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex flex-col gap-1">
                            <StatusBadge
                              label={schedule.type}
                              variant="info"
                              dot={false}
                              className="w-fit"
                            />
                            <span className="text-xs text-[#6B7280]">
                              {profDisplayName}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-sm text-[#111827]">
                          <div>{schedule.title}</div>
                          <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">
                            #{schedule.id.slice(0, 8).toUpperCase()}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[#4B5563]">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                            <span>
                              {formatDateString(schedule.date)} às{" "}
                              {schedule.time}
                            </span>
                          </span>
                        </td>
                        <td
                          className="py-3.5 px-4 text-xs text-[#6B7280] max-w-xs truncate"
                          title={schedule.info || undefined}
                        >
                          {schedule.info || "-"}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col gap-1">
                            <StatusBadge
                              label={schedule.status}
                              variant={getScheduleStatusVariant(schedule.status)}
                            />
                            {schedule.status === "Expirado" && (
                              <span className="text-[11px] text-[#6B7280]">
                                Horário já passou
                              </span>
                            )}
                            {schedule.status === "Cancelado" &&
                              schedule.cancelledBy === "PROFESSIONAL" && (
                                <span className="text-[11px] text-rose-600">
                                  Pelo profissional
                                </span>
                              )}
                          </div>
                        </td>
                        <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSchedule(schedule)}
                              className={`${PORTAL_SECONDARY_BTN} px-2.5 py-1.5 text-xs`}
                              title="Ver detalhes completos"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Detalhes</span>
                            </button>

                            {schedule.canCancel && (
                              <button
                                type="button"
                                onClick={() => handleCancelSchedule(schedule)}
                                disabled={actionLoading === schedule.id}
                                className={PORTAL_DANGER_BTN}
                              >
                                {actionLoading === schedule.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                <span>Cancelar</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-[#F0F1F6] text-xs text-[#6B7280]">
                <span>
                  Página <strong className="text-[#111827]">{page}</strong> de{" "}
                  <strong className="text-[#111827]">{totalPages}</strong> (
                  {totalFiltered} registro(s))
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`${PORTAL_SECONDARY_BTN} px-3 py-1.5 text-xs disabled:opacity-40`}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`${PORTAL_SECONDARY_BTN} px-3 py-1.5 text-xs disabled:opacity-40`}
                  >
                    <span>Próxima</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </PortalCard>

      {/* Schedule Detail Modal */}
      {selectedSchedule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => setSelectedSchedule(null)}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto relative border border-[#E6E8F0] text-left"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-modal-title"
          >
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex justify-between items-center">
              <div className="flex gap-2.5 items-center text-[#111827]">
                <span className="h-8 w-8 rounded-lg bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </span>
                <div>
                  <h2
                    id="detail-modal-title"
                    className="font-semibold text-base text-[#111827]"
                  >
                    Detalhes do agendamento
                  </h2>
                  <p className="text-[11px] font-mono text-[#6B7280]">
                    Protocolo #{selectedSchedule.id.slice(0, 8).toUpperCase()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSchedule(null)}
                className="text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA] transition-colors p-1.5 rounded-lg"
                aria-label="Fechar detalhes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Status summary banner */}
              <div className="p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#6B7280]">
                    Status atual
                  </span>
                  <StatusBadge
                    label={selectedSchedule.status}
                    variant={getScheduleStatusVariant(selectedSchedule.status)}
                  />
                </div>
                <p className="text-xs text-[#4B5563] leading-relaxed">
                  {getScheduleStatusDescription(selectedSchedule)}
                </p>
              </div>

              {/* Structured details */}
              <div className="divide-y divide-[#F0F1F6] text-xs">
                <div className="py-2.5 first:pt-0 flex justify-between gap-4">
                  <span className="text-[#6B7280]">Especialidade</span>
                  <StatusBadge
                    label={selectedSchedule.type}
                    variant="info"
                    dot={false}
                  />
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#6B7280]">Finalidade</span>
                  <span className="font-semibold text-[#111827] text-right">
                    {selectedSchedule.title}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#6B7280]">Data e horário</span>
                  <span className="font-medium text-[#111827] inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#9CA3AF]" />
                    <span>
                      {formatDateString(selectedSchedule.date)} às{" "}
                      {selectedSchedule.time}
                    </span>
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#6B7280]">Profissional</span>
                  <span className="font-medium text-[#111827] inline-flex items-center gap-1.5 text-right">
                    <UserCheck className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
                    <span>
                      {formatProfessionalName(
                        selectedSchedule.professionalName ??
                          selectedSchedule.slot?.professional?.name,
                      )}
                    </span>
                  </span>
                </div>
                {(selectedSchedule.professionalEmail ??
                  selectedSchedule.slot?.professional?.email) && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <span className="text-[#6B7280]">E-mail do setor</span>
                    <span className="text-[#4B5563] inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-[#9CA3AF]" />
                      <span>
                        {selectedSchedule.professionalEmail ??
                          selectedSchedule.slot?.professional?.email}
                      </span>
                    </span>
                  </div>
                )}
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#6B7280]">Solicitado em</span>
                  <span className="text-[#4B5563]">
                    {formatDateTimeBr(selectedSchedule.createdAt)}
                  </span>
                </div>
                {selectedSchedule.cancelledAt && (
                  <div className="py-2.5 flex justify-between gap-4">
                    <span className="text-[#6B7280]">Cancelado em</span>
                    <span className="text-rose-600 font-medium">
                      {formatDateTimeBr(selectedSchedule.cancelledAt)}
                    </span>
                  </div>
                )}
              </div>

              {/* Full observations */}
              <div>
                <span className={PORTAL_LABEL_CLS}>
                  Observações informadas
                </span>
                <div className="mt-1 p-3.5 rounded-xl bg-[#FAFBFD] border border-[#E6E8F0] text-xs text-[#374151] whitespace-pre-wrap break-words min-h-[56px]">
                  {selectedSchedule.info?.trim()
                    ? selectedSchedule.info
                    : "Nenhuma observação adicional foi informada nesta solicitação."}
                </div>
              </div>

              {/* Calendar Export & Reminders */}
              {selectedSchedule.canCancel && (
                <div className="p-3.5 rounded-xl bg-[#EFF4FF]/60 border border-[#DBEAFE] space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#1E3A8A]">
                    <Bell className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                    <span>
                      Lembretes automáticos serão enviados por e-mail e Push (24h e 1h antes).
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const gcalUrl = buildGoogleCalendarUrl(selectedSchedule);
                      return gcalUrl ? (
                        <a
                          href={gcalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${PORTAL_SECONDARY_BTN} text-xs px-3 py-1.5`}
                        >
                          <CalendarPlus className="h-3.5 w-3.5 text-[#1D4ED8]" />
                          <span>Google Calendar</span>
                        </a>
                      ) : null;
                    })()}
                    <button
                      type="button"
                      onClick={() => {
                        if (downloadScheduleIcs(selectedSchedule)) {
                          toast.success("Arquivo .ics baixado com alarme de 1h antes.");
                        }
                      }}
                      className={`${PORTAL_SECONDARY_BTN} text-xs px-3 py-1.5`}
                    >
                      <Download className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      <span>Baixar .ics (Apple / Outlook)</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[#F0F1F6] pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedSchedule(null)}
                  className={PORTAL_SECONDARY_BTN}
                >
                  Fechar
                </button>
                {selectedSchedule.canCancel && (
                  <button
                    type="button"
                    onClick={() => handleCancelSchedule(selectedSchedule)}
                    disabled={actionLoading === selectedSchedule.id}
                    className={PORTAL_DANGER_BTN}
                  >
                    {actionLoading === selectedSchedule.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>Cancelar agendamento</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Booking Form Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto relative border border-[#E6E8F0] text-left"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex justify-between items-center">
              <div className="flex gap-2.5 items-center text-[#111827]">
                <span className="h-8 w-8 rounded-lg bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center">
                  <Calendar className="h-4 w-4" />
                </span>
                <h2
                  id="modal-title"
                  className="font-semibold text-base text-[#111827]"
                >
                  Solicitar agendamento
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA] transition-colors p-1.5 rounded-lg"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6">
              {submitError && (
                <div
                  className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2"
                  role="alert"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label htmlFor="type" className={PORTAL_LABEL_CLS}>
                    Tipo de serviço
                  </label>
                  <select
                    id="type"
                    className={PORTAL_SELECT_CLS}
                    {...register("type")}
                  >
                    <option value="Assistência Jurídica">
                      Assistência Jurídica
                    </option>
                    <option value="Fisioterapia">Fisioterapia</option>
                    <option value="Enfermaria">Enfermaria</option>
                    <option value="Psicologia">Psicologia</option>
                    <option value="Administrativo">Administrativo</option>
                  </select>
                  {errors.type?.message && (
                    <span className="text-xs text-rose-600 font-medium mt-1 block">
                      {errors.type.message}
                    </span>
                  )}
                </div>

                <div>
                  <label htmlFor="title" className={PORTAL_LABEL_CLS}>
                    Título / finalidade do agendamento
                  </label>
                  <select
                    id="title"
                    className={PORTAL_SELECT_CLS}
                    {...register("title")}
                  >
                    <option value="Primeira Consulta">Primeira Consulta</option>
                    <option value="Retorno">Retorno</option>
                    <option value="Acompanhamento">Acompanhamento</option>
                    <option value="Outros">Outros</option>
                  </select>
                  {errors.title?.message && (
                    <span className="text-xs text-rose-600 font-medium mt-1 block">
                      {errors.title.message}
                    </span>
                  )}
                </div>

                {selectedTitle === "Outros" && (
                  <Input
                    label="Especifique a finalidade (opcional)"
                    placeholder="Ex: Dúvidas contratuais, Exame específico..."
                    error={errors.customTitle?.message}
                    {...register("customTitle")}
                  />
                )}

                <div>
                  <label htmlFor="slotId" className={PORTAL_LABEL_CLS}>
                    Vagas disponíveis
                  </label>
                  {loadingSlots ? (
                    <div className="text-xs text-[#6B7280] py-2">
                      Buscando horários disponíveis...
                    </div>
                  ) : availableSlots.length === 0 ? (
                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                      Nenhum horário disponível para esta especialidade no
                      momento.
                    </div>
                  ) : (
                    <select
                      id="slotId"
                      className={PORTAL_SELECT_CLS}
                      {...register("slotId")}
                    >
                      {availableSlots.map((slot) => {
                        const dateFormatted = formatDateString(slot.date);
                        const professionalName = formatProfessionalName(
                          slot.professional?.name,
                        );
                        return (
                          <option key={slot.id} value={slot.id}>
                            {dateFormatted} às {slot.time} — {professionalName}
                          </option>
                        );
                      })}
                    </select>
                  )}
                  {errors.slotId?.message && (
                    <span className="text-xs text-rose-600 font-medium mt-1 block">
                      {errors.slotId.message}
                    </span>
                  )}
                </div>

                <div>
                  <label htmlFor="info" className={PORTAL_LABEL_CLS}>
                    Informações adicionais / detalhes
                  </label>
                  <textarea
                    id="info"
                    rows={3}
                    placeholder="Descreva detalhes importantes da solicitação..."
                    className="flex w-full rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                    {...register("info")}
                  />
                  {errors.info?.message && (
                    <span className="text-xs text-rose-600 font-medium mt-1 block">
                      {errors.info.message}
                    </span>
                  )}
                </div>

                <div className="flex justify-end gap-2.5 border-t border-[#F0F1F6] pt-4 mt-4">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className={PORTAL_SECONDARY_BTN}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={
                      actionLoading === "submitting" ||
                      availableSlots.length === 0
                    }
                    className={PORTAL_PRIMARY_BTN}
                  >
                    {actionLoading === "submitting" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Confirmar solicitação</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {ConfirmDialogModal}
    </div>
  );
}
