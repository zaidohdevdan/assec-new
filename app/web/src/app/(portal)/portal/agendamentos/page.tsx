"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "sonner";
import { Calendar, PlusCircle, Clock, AlertCircle, X, Trash2, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ScheduleSlot } from "@/lib/types";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_BTN,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

// Helper to format date string safely without timezone offsets
const formatDateString = (dateStr: string) => {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

// Validation schema for scheduling requests
const scheduleSchema = z.object({
  type: z.string().min(1, "Selecione o tipo de agendamento"),
  title: z.string().min(1, "Selecione a finalidade do agendamento"),
  customTitle: z.string().optional(),
  slotId: z.string().min(1, "Selecione uma vaga disponível"),
  info: z.string().optional(),
});

type ScheduleFormData = z.infer<typeof scheduleSchema>;

interface ScheduleItem {
  id: string;
  type: string;
  title: string;
  date: string;
  time: string;
  info?: string;
  status: string;
  createdAt: string;
  slot?: {
    professional?: {
      name: string;
      email: string;
    };
  };
}

export default function AgendamentosPage() {
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  const [schedules, setSchedules] = React.useState<ScheduleItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);

  // States for available slots
  const [availableSlots, setAvailableSlots] = React.useState<ScheduleSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);

  // Filter states
  const [statusFilter, setStatusFilter] = React.useState<string>("Todos");
  const [typeFilter, setTypeFilter] = React.useState<string>("Todos");

  const filteredSchedules = schedules.filter((schedule) => {
    const matchesStatus = statusFilter === "Todos" || schedule.status === statusFilter;
    const matchesType = typeFilter === "Todos" || schedule.type === typeFilter;
    return matchesStatus && matchesType;
  });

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

  // Fetch available slots when category changes
  React.useEffect(() => {
    if (!selectedType || !modalOpen) return;

    const fetchAvailableSlots = async () => {
      setLoadingSlots(true);
      try {
        const res = await apiFetch(`/slots?type=${encodeURIComponent(selectedType)}`);
        if (res.ok) {
          const data: ScheduleSlot[] = await res.json();
          const todayStr = new Date().toLocaleDateString("sv-SE");
          const validSlots = data.filter((s) => s.date >= todayStr);
          setAvailableSlots(validSlots);
          if (validSlots.length > 0) {
            setValue("slotId", validSlots[0].id);
          } else {
            setValue("slotId", "");
          }
        }
      } catch (err) {
        console.error("Error fetching slots:", err);
      } finally {
        setLoadingSlots(false);
      }
    };

    fetchAvailableSlots();
  }, [selectedType, modalOpen, setValue]);

  const fetchSchedules = async () => {
    try {
      const res = await apiFetch("/schedules");
      if (res.ok) {
        const data = await res.json();
        setSchedules(data);
      }
    } catch (err) {
      console.error("Error fetching schedules:", err);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchSchedules();
  }, []);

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
          info: data.info,
        }),
      });

      if (res.ok) {
        setModalOpen(false);
        reset();
        await fetchSchedules();
      } else {
        const errData = await res.json();
        setSubmitError(errData?.message ?? "Ocorreu um erro ao processar o agendamento.");
      }
    } catch (err) {
      console.error("Error making schedule request:", err);
      setSubmitError("Erro de conexão. Verifique se o servidor do backend está ativo.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelSchedule = async (id: string) => {
    const ok = await confirm({
      title: "Cancelar Agendamento?",
      subtitle: "A vaga voltará a ficar disponível na agenda.",
      description: "Tem certeza que deseja cancelar este agendamento?",
      confirmLabel: "Confirmar Cancelamento",
    });
    if (!ok) return;

    setActionLoading(id);
    try {
      const res = await apiFetch(`/schedules/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status: "Cancelado" }),
      });

      if (res.ok) {
        await fetchSchedules();
      } else {
        toast.error("Erro ao cancelar o agendamento.");
      }
    } catch (err) {
      console.error("Error cancelling schedule:", err);
      toast.error("Erro ao conectar ao servidor.");
    } finally {
      setActionLoading(null);
    }
  };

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
            onClick={() => setModalOpen(true)}
            className={PORTAL_PRIMARY_BTN}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Solicitar agendamento</span>
          </button>
        }
      />

      {/* Main content area */}
      <PortalCard
        title="Histórico de solicitações"
        description={
          loading
            ? "Carregando..."
            : `${filteredSchedules.length} agendamento(s) exibido(s)`
        }
      >
        {loading ? (
          <PortalTableSkeleton rows={5} cols={5} />
        ) : (
          <>
            {schedules.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-3 pb-5 mb-5 border-b border-[#F0F1F6]">
                <div className="w-full sm:w-48">
                  <label htmlFor="status-filter" className={PORTAL_LABEL_CLS}>
                    Filtrar por status
                  </label>
                  <select
                    id="status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className={PORTAL_SELECT_CLS}
                  >
                    <option value="Todos">Todos</option>
                    <option value="Agendado">Agendado</option>
                    <option value="Cancelado">Cancelado</option>
                  </select>
                </div>

                <div className="w-full sm:w-56">
                  <label htmlFor="type-filter" className={PORTAL_LABEL_CLS}>
                    Filtrar por especialidade
                  </label>
                  <select
                    id="type-filter"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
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
              </div>
            )}

            {schedules.length === 0 ? (
              <div className="text-center py-12 text-[#6B7280] space-y-3">
                <Calendar className="h-10 w-10 text-[#D1D5DB] mx-auto" />
                <p className="font-semibold text-base text-[#111827]">
                  Nenhum agendamento encontrado
                </p>
                <p className="text-xs sm:text-sm max-w-sm mx-auto">
                  Você ainda não fez nenhuma solicitação de agendamento. Clique em &ldquo;Solicitar agendamento&rdquo; para iniciar.
                </p>
              </div>
            ) : filteredSchedules.length === 0 ? (
              <div className="text-center py-12 text-[#6B7280] text-sm">
                Nenhum agendamento corresponde aos filtros selecionados.
              </div>
            ) : (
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
                    {filteredSchedules.map((schedule) => (
                      <tr key={schedule.id} className="text-[#111827] hover:bg-[#F8F9FC] transition-colors">
                        <td className="py-3.5 pr-4">
                          <div className="flex flex-col gap-1">
                            <StatusBadge label={schedule.type} variant="info" dot={false} className="w-fit" />
                            {schedule.slot?.professional?.name && (
                              <span className="text-xs text-[#6B7280]">
                                Dr(a). {schedule.slot.professional.name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-medium text-sm text-[#111827]">
                          {schedule.title}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[#4B5563]">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                            <span>
                              {formatDateString(schedule.date)} às {schedule.time}
                            </span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#6B7280] max-w-xs truncate" title={schedule.info}>
                          {schedule.info || "-"}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusBadge
                            label={schedule.status}
                            variant={
                              schedule.status === "Agendado"
                                ? "success"
                                : schedule.status === "Cancelado"
                                ? "danger"
                                : "warning"
                            }
                          />
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          {schedule.status !== "Cancelado" && (
                            <button
                              type="button"
                              onClick={() => handleCancelSchedule(schedule.id)}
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
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </PortalCard>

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
                <h2 id="modal-title" className="font-semibold text-base text-[#111827]">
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
                <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2" role="alert">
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
                    <option value="Assistência Jurídica">Assistência Jurídica</option>
                    <option value="Fisioterapia">Fisioterapia</option>
                    <option value="Enfermaria">Enfermaria</option>
                    <option value="Psicologia">Psicologia</option>
                    <option value="Administrativo">Administrativo</option>
                  </select>
                  {errors.type?.message && (
                    <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.type.message}</span>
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
                    <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.title.message}</span>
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
                    <div className="text-xs text-[#6B7280] py-2">Buscando horários disponíveis...</div>
                  ) : availableSlots.length === 0 ? (
                    <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                      Nenhum horário disponível para esta especialidade no momento.
                    </div>
                  ) : (
                    <select
                      id="slotId"
                      className={PORTAL_SELECT_CLS}
                      {...register("slotId")}
                    >
                      {availableSlots.map((slot) => {
                        const dateFormatted = formatDateString(slot.date);
                        const professionalName = slot.professional?.name || "Profissional";
                        return (
                          <option key={slot.id} value={slot.id}>
                            {dateFormatted} às {slot.time} — Dr(a). {professionalName}
                          </option>
                        );
                      })}
                    </select>
                  )}
                  {errors.slotId?.message && (
                    <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.slotId.message}</span>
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
                    <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.info.message}</span>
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
                    disabled={actionLoading === "submitting" || availableSlots.length === 0}
                    className={PORTAL_PRIMARY_BTN}
                  >
                    {actionLoading === "submitting" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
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
