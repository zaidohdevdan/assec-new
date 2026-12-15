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
  Trash2,
  AlertCircle,
  CheckCircle2,
  User,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  UserX,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { ScheduleSlot } from "@/lib/types";
import {
  formatDateString,
  getFortalezaNowClient,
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

const slotBatchSchema = z.object({
  date: z.string().min(1, "Selecione a data das vagas"),
  times: z.string().min(1, "Insira pelo menos um horário"),
});

type SlotBatchFormData = z.infer<typeof slotBatchSchema>;

const AGENDA_PAGE_SIZE = 10;

export default function ProfessionalAgendaPage() {
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  const [slots, setSlots] = React.useState<ScheduleSlot[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);

  const [statusFilter, setStatusFilter] = React.useState<string>("Todos");
  const [dateFilter, setDateFilter] = React.useState<string>("");
  const [searchTerm, setSearchTerm] = React.useState<string>("");
  const [page, setPage] = React.useState(1);
  const [minDate, setMinDate] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    setMinDate(getFortalezaNowClient().date);
  }, []);

  const filteredSlots = React.useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return slots.filter((slot) => {
      const matchesStatus =
        statusFilter === "Todos" || slot.status === statusFilter;
      const matchesDate = !dateFilter || slot.date === dateFilter;
      const matchesSearch =
        !query ||
        (slot.schedule?.user?.name || "").toLowerCase().includes(query) ||
        (slot.schedule?.user?.matricula || "").toLowerCase().includes(query) ||
        (slot.schedule?.title || "").toLowerCase().includes(query) ||
        (slot.schedule?.info || "").toLowerCase().includes(query);

      return matchesStatus && matchesDate && matchesSearch;
    });
  }, [slots, statusFilter, dateFilter, searchTerm]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSlots.length / AGENDA_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const paginatedSlots = filteredSlots.slice(
    (safePage - 1) * AGENDA_PAGE_SIZE,
    safePage * AGENDA_PAGE_SIZE,
  );

  React.useEffect(() => {
    setPage(1);
  }, [statusFilter, dateFilter, searchTerm]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SlotBatchFormData>({
    resolver: zodResolver(slotBatchSchema),
    defaultValues: {
      date: "",
      times: "",
    },
  });

  const fetchSlots = React.useCallback(async () => {
    try {
      const res = await apiFetch("/slots");
      if (res.ok) {
        const data = await res.json();
        setSlots(data);
      }
    } catch (err) {
      console.error("Error fetching slots:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchSlots();
  }, [fetchSlots]);

  const onSubmit = async (data: SlotBatchFormData) => {
    setSubmitError(null);
    setSuccessMessage(null);
    setActionLoading("submitting");

    const timeList = data.times
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const validTimeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    const invalidTimes = timeList.filter((t) => !validTimeRegex.test(t));

    if (invalidTimes.length > 0) {
      setSubmitError(
        `Os seguintes horários estão em formato inválido: ${invalidTimes.join(", ")}. Use o formato HH:MM separados por vírgula (ex: 08:00, 09:30, 11:00).`,
      );
      setActionLoading(null);
      return;
    }

    try {
      const slotsPayload = timeList.map((time) => ({
        date: data.date,
        time,
      }));

      const res = await apiFetch("/slots", {
        method: "POST",
        body: JSON.stringify({ slots: slotsPayload }),
      });

      if (res.ok) {
        const result = await res.json().catch(() => null);
        const createdCount = result?.count ?? slotsPayload.length;
        const skipped = result?.skippedDuplicates ?? 0;
        setSuccessMessage(
          skipped > 0
            ? `${createdCount} vaga(s) criada(s) (${skipped} horário(s) duplicado(s) ignorado(s)).`
            : `${createdCount} vaga(s) de atendimento criada(s) com sucesso!`,
        );
        reset();
        await fetchSlots();
      } else {
        const errData = await res.json().catch(() => ({}));
        setSubmitError(
          errData?.message ?? "Ocorreu um erro ao criar as vagas.",
        );
      }
    } catch (err) {
      console.error("Error creating slots:", err);
      setSubmitError(
        "Erro de conexão. Verifique se o servidor do backend está ativo.",
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevokeSlot = async (slot: ScheduleSlot) => {
    const isReserved = slot.status === "Reservado";
    const confirmMessage = isReserved
      ? `Atenção: Esta vaga está reservada pelo associado "${slot.schedule?.user?.name}". Ao revogá-la, o agendamento dele será cancelado permanentemente e ele será notificado. Deseja continuar?`
      : "Tem certeza que deseja revogar esta vaga?";

    const ok = await confirm({
      title: "Revogar Vaga de Atendimento?",
      description: confirmMessage,
      confirmLabel: "Revogar Vaga",
    });
    if (!ok) return;

    setActionLoading(slot.id);
    try {
      const res = await apiFetch(`/slots/${slot.id}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Vaga revogada com sucesso.");
        await fetchSlots();
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData?.message ?? "Erro ao revogar a vaga de atendimento.");
      }
    } catch (err) {
      console.error("Error revoking slot:", err);
      toast.error("Erro de conexão ao servidor.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleMarkAttendance = async (
    scheduleId: string,
    status: "Realizado" | "Não compareceu",
  ) => {
    setActionLoading(`att-${scheduleId}`);
    try {
      const res = await apiFetch(`/schedules/${scheduleId}/attendance`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      if (res.ok) {
        toast.success(`Atendimento marcado como "${status}".`);
        await fetchSlots();
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData?.message ?? "Erro ao registrar comparecimento.");
      }
    } catch (err) {
      console.error("Error updating attendance:", err);
      toast.error("Erro de conexão ao servidor.");
    } finally {
      setActionLoading(null);
    }
  };

  const totalCount = slots.length;
  const reservedCount = slots.filter((s) => s.status === "Reservado").length;
  const availableCount = slots.filter((s) => s.status === "Disponível").length;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Minha agenda de atendimentos"
        description="Crie vagas de atendimento em lote e gerencie os horários marcados pelos associados."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Minha agenda" },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricSparkCard
          label="Total de horários"
          value={loading ? "..." : totalCount}
          subtitle="Vagas cadastradas"
          icon={<Calendar className="h-4 w-4 text-[#1D4ED8]" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Reservados"
          value={loading ? "..." : reservedCount}
          subtitle="Consultas confirmadas"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Disponíveis"
          value={loading ? "..." : availableCount}
          subtitle="Abertos para agendamento"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <PortalCard
          className="lg:col-span-1 self-start"
          title="Disponibilizar vagas"
          description="Informe data e horários em lote"
          icon={<PlusCircle className="h-4 w-4 text-[#1D4ED8]" />}
        >
          {submitError && (
            <div
              className="mb-4 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {successMessage && (
            <div
              className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-700 flex items-center gap-2"
              role="alert"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="Data de atendimento"
              type="date"
              min={minDate}
              error={errors.date?.message}
              {...register("date")}
            />

            <div>
              <label htmlFor="times" className={PORTAL_LABEL_CLS}>
                Horários de atendimento
              </label>
              <textarea
                id="times"
                rows={3}
                placeholder="Ex: 08:00, 09:00, 10:00, 14:00, 15:30"
                className="flex w-full rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                {...register("times")}
              />
              <span className="text-[11px] text-[#6B7280] mt-1 block">
                Separe os horários por vírgula no formato 24h (HH:MM).
              </span>
              {errors.times?.message && (
                <span className="text-xs text-rose-600 font-medium mt-1 block">
                  {errors.times.message}
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={actionLoading === "submitting"}
              className={`${PORTAL_PRIMARY_BTN} w-full`}
            >
              {actionLoading === "submitting" && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              <span>Criar horários</span>
            </button>
          </form>
        </PortalCard>

        <PortalCard
          className="lg:col-span-2"
          title="Grade de horários criados"
          description={`${filteredSlots.length} horário(s) exibido(s)`}
          icon={<Calendar className="h-4 w-4 text-[#1D4ED8]" />}
        >
          {loading ? (
            <PortalTableSkeleton rows={5} cols={4} />
          ) : (
            <>
              {slots.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-5 mb-5 border-b border-[#F0F1F6]">
                  <div>
                    <label htmlFor="agenda-search" className={PORTAL_LABEL_CLS}>
                      Buscar associado / assunto
                    </label>
                    <div className="relative flex items-center">
                      <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
                      <input
                        id="agenda-search"
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Nome, matrícula..."
                        className={`${PORTAL_INPUT_CLS} pl-9`}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="status-filter" className={PORTAL_LABEL_CLS}>
                      Filtrar por status
                    </label>
                    <select
                      id="status-filter"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className={PORTAL_SELECT_CLS}
                    >
                      <option value="Todos">Todos os status</option>
                      <option value="Disponível">Disponível</option>
                      <option value="Reservado">Reservado</option>
                      <option value="Realizado">Realizado</option>
                      <option value="Não compareceu">Não compareceu</option>
                      <option value="Expirado">Expirado (Passado)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="date-filter" className={PORTAL_LABEL_CLS}>
                      Filtrar por data
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="date-filter"
                        type="date"
                        value={dateFilter}
                        onChange={(e) => setDateFilter(e.target.value)}
                        className={`${PORTAL_INPUT_CLS} pr-14`}
                      />
                      {dateFilter && (
                        <button
                          type="button"
                          onClick={() => setDateFilter("")}
                          className="absolute right-2.5 text-[#6B7280] hover:text-[#111827] text-xs font-medium"
                        >
                          Limpar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {slots.length === 0 ? (
                <div className="text-center py-12 text-[#6B7280] space-y-2.5">
                  <Clock className="h-9 w-9 text-[#D1D5DB] mx-auto" />
                  <p className="font-semibold text-base text-[#111827]">
                    Agenda vazia
                  </p>
                  <p className="text-xs sm:text-sm max-w-sm mx-auto">
                    Você ainda não disponibilizou nenhuma vaga de atendimento.
                    Use o formulário ao lado para cadastrar.
                  </p>
                </div>
              ) : filteredSlots.length === 0 ? (
                <div className="text-center py-12 text-[#6B7280] text-sm">
                  Nenhuma vaga corresponde aos filtros selecionados.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                          <th className="pb-3 pr-4">Data e hora</th>
                          <th className="pb-3 px-4">Status</th>
                          <th className="pb-3 px-4">Associado / informações</th>
                          <th className="pb-3 pl-4 text-right">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0F1F6]">
                        {paginatedSlots.map((slot) => {
                          const schedule = slot.schedule;
                          const associate = schedule?.user;
                          const isPast = isSlotPastClient(slot.date, slot.time);
                          const isFinalized =
                            slot.status === "Realizado" ||
                            slot.status === "Não compareceu";
                          const canRecordAttendance =
                            Boolean(schedule) &&
                            schedule?.status !== "Cancelado" &&
                            !isFinalized;
                          const canRevoke =
                            !isFinalized && !(isPast && Boolean(schedule));

                          return (
                            <tr
                              key={slot.id}
                              className="text-[#111827] hover:bg-[#F8F9FC] transition-colors"
                            >
                              <td className="py-3.5 pr-4 font-medium whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5">
                                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                                  <span>
                                    {formatDateString(slot.date)} às {slot.time}
                                  </span>
                                </span>
                              </td>
                              <td className="py-3.5 px-4">
                                <StatusBadge
                                  label={slot.status}
                                  variant={getScheduleStatusVariant(slot.status)}
                                />
                              </td>
                              <td className="py-3.5 px-4">
                                {schedule && associate ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5 font-semibold text-xs text-[#111827]">
                                      <User className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
                                      <span>{associate.name}</span>
                                      {associate.matricula && (
                                        <span className="text-[11px] text-[#6B7280] font-normal font-mono">
                                          ({associate.matricula})
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[#4B5563]">
                                      <strong className="text-[#111827]">
                                        Assunto:
                                      </strong>{" "}
                                      {schedule.title}
                                    </p>
                                    {schedule.info && (
                                      <p className="text-[11px] text-[#6B7280] italic bg-[#FAFBFD] border border-[#E6E8F0] px-2 py-1 rounded-md">
                                        &ldquo;{schedule.info}&rdquo;
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-[#9CA3AF]">
                                    -
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {canRecordAttendance && schedule && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMarkAttendance(
                                            schedule.id,
                                            "Realizado",
                                          )
                                        }
                                        disabled={
                                          actionLoading === `att-${schedule.id}`
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-medium transition-colors"
                                        title="Confirmar atendimento realizado"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        <span>Realizado</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleMarkAttendance(
                                            schedule.id,
                                            "Não compareceu",
                                          )
                                        }
                                        disabled={
                                          actionLoading === `att-${schedule.id}`
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-medium transition-colors"
                                        title="Registrar ausência do associado"
                                      >
                                        <UserX className="h-3.5 w-3.5" />
                                        <span>Falta</span>
                                      </button>
                                    </>
                                  )}

                                  {canRevoke ? (
                                    <button
                                      type="button"
                                      onClick={() => handleRevokeSlot(slot)}
                                      disabled={actionLoading === slot.id}
                                      className={PORTAL_DANGER_BTN}
                                    >
                                      {actionLoading === slot.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Trash2 className="h-3.5 w-3.5" />
                                      )}
                                      <span>Revogar</span>
                                    </button>
                                  ) : (
                                    !canRecordAttendance && (
                                      <span className="text-xs text-[#9CA3AF] italic pr-2">
                                        Encerrado
                                      </span>
                                    )
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-[#F0F1F6] text-xs text-[#6B7280]">
                      <span>
                        Página{" "}
                        <strong className="text-[#111827]">{safePage}</strong>{" "}
                        de{" "}
                        <strong className="text-[#111827]">{totalPages}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className={`${PORTAL_SECONDARY_BTN} px-3 py-1.5 text-xs disabled:opacity-40`}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          <span>Anterior</span>
                        </button>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() =>
                            setPage((p) => Math.min(totalPages, p + 1))
                          }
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
            </>
          )}
        </PortalCard>
      </div>
      {ConfirmDialogModal}
    </div>
  );
}
