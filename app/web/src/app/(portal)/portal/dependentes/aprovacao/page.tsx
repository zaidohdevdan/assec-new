"use client";

import * as React from "react";
import { apiFetch } from "@/lib/api";
import { usePortalUser } from "../../../PortalUserContext";
import type {
  DependentRelationship,
  DependentReviewItem,
  DependentReviewQueueResponse,
  DependentStatus,
} from "@/lib/types";
import {
  ShieldAlert,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  UserCheck,
  X,
  Calendar,
  CreditCard,
} from "lucide-react";
import {
  PortalPageHeader,
  PortalCard,
  MetricSparkCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_BTN,
  PORTAL_DANGER_SOLID_BTN,
  PORTAL_LABEL_CLS,
  type StatusBadgeVariant,
} from "@/components/portal/ui";

type FilterTab = "PENDENTE" | "APROVADO" | "REJEITADO" | "ALL";

const RELATIONSHIP_LABELS: Record<DependentRelationship, string> = {
  CONJUGE: "Cônjuge",
  COMPANHEIRO: "Companheiro(a)",
  FILHO: "Filho",
  FILHA: "Filha",
  ENTEADO: "Enteado(a)",
  PAI: "Pai",
  MAE: "Mãe",
  OUTRO: "Outro",
};

const STATUS_BADGES: Record<
  DependentStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  PENDENTE: {
    label: "Pendente",
    variant: "warning",
  },
  APROVADO: {
    label: "Aprovado",
    variant: "success",
  },
  REJEITADO: {
    label: "Rejeitado",
    variant: "danger",
  },
};

function maskCpf(cpf: string | null): string {
  if (!cpf) return "Não informado";
  const digits = cpf.replace(/\D/g, "");
  if (digits.length !== 11) return "***";
  return `***.***.${digits.substring(6, 9)}-**`;
}

function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "---";
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

export default function AprovacaoDependentesPage() {
  const { user } = usePortalUser();
  const isReviewer =
    user?.role === "ADMIN" ||
    user?.role === "PRESIDENT" ||
    user?.role === "EDITOR";

  const [filter, setFilter] = React.useState<FilterTab>("PENDENTE");
  const [items, setItems] = React.useState<DependentReviewItem[]>([]);
  const [counts, setCounts] = React.useState({
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  // Review Modal State
  const [reviewTarget, setReviewTarget] =
    React.useState<DependentReviewItem | null>(null);
  const [decision, setDecision] = React.useState<"APROVADO" | "REJEITADO">(
    "APROVADO"
  );
  const [reviewNotes, setReviewNotes] = React.useState("");
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const loadQueue = React.useCallback(async () => {
    if (!isReviewer) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/dependents/review?status=${filter}`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.message ?? "Não foi possível carregar a fila.");
        return;
      }
      const data = (await res.json()) as DependentReviewQueueResponse;
      setItems(data.items ?? []);
      if (data.counts) setCounts(data.counts);
    } catch {
      setErrorMsg("Erro de conexão ao consultar fila de aprovação.");
    } finally {
      setLoading(false);
    }
  }, [filter, isReviewer]);

  React.useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleDownloadDocument = async (item: DependentReviewItem) => {
    setDownloadingId(item.id);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/dependents/${item.id}/document`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.message ?? "Não foi possível baixar o documento.");
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const ext =
        item.documentMimeType === "application/pdf"
          ? "pdf"
          : item.documentMimeType === "image/png"
          ? "png"
          : item.documentMimeType === "image/jpeg"
          ? "jpg"
          : "webp";
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `comprovante-${item.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setErrorMsg("Erro de conexão ao baixar documento.");
    } finally {
      setDownloadingId(null);
    }
  };

  const openReviewModal = (
    item: DependentReviewItem,
    nextDecision: "APROVADO" | "REJEITADO"
  ) => {
    setReviewTarget(item);
    setDecision(nextDecision);
    setReviewNotes("");
    setModalError(null);
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;

    if (decision === "REJEITADO" && reviewNotes.trim().length < 5) {
      setModalError(
        "Informe o motivo da rejeição (mínimo de 5 caracteres) para orientar o associado."
      );
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      const res = await apiFetch(`/dependents/${reviewTarget.id}/review`, {
        method: "PATCH",
        body: JSON.stringify({
          decision,
          reviewNotes: reviewNotes.trim() ? reviewNotes.trim() : null,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        const msg = Array.isArray(err?.errors)
          ? err.errors.join(" ")
          : err?.message ?? "Não foi possível registrar a análise.";
        setModalError(msg);
        return;
      }

      setSuccessMsg(
        decision === "APROVADO"
          ? `Dependente "${reviewTarget.name}" aprovado com sucesso!`
          : `Dependente "${reviewTarget.name}" marcado como rejeitado.`
      );
      setReviewTarget(null);
      setTimeout(() => setSuccessMsg(null), 4500);
      await loadQueue();
    } catch {
      setModalError("Erro de conexão com o servidor.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isReviewer) {
    return (
      <PortalCard className="max-w-lg mx-auto">
        <div className="py-6 text-center space-y-3">
          <div className="mx-auto h-11 w-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h1 className="font-semibold text-lg text-[#111827]">
            Acesso restrito
          </h1>
          <p className="text-sm text-[#6B7280]">
            Apenas perfis de Administração, Presidência ou Editoria podem aprovar
            ou rejeitar dependentes.
          </p>
        </div>
      </PortalCard>
    );
  }

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Aprovação de dependentes"
        description="Confira a documentação comprobatória enviada pelos associados antes de ativar os dependentes na carteira digital."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Dependentes", href: "/portal/dependentes" },
          { label: "Aprovação" },
        ]}
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricSparkCard
          label="Aguardando análise"
          value={loading ? "..." : counts.pending}
          subtitle="Solicitações pendentes"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Aprovados"
          value={loading ? "..." : counts.approved}
          subtitle="Ativos na carteira digital"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Rejeitados"
          value={loading ? "..." : counts.rejected}
          subtitle="Aguardando correção"
          icon={<XCircle className="h-4 w-4 text-rose-600" />}
          loading={loading}
        />
      </div>

      {/* Filter Tabs (Segmented Control) */}
      <div className="inline-flex flex-wrap bg-white p-1 rounded-xl border border-[#E6E8F0] gap-1">
        {(
          [
            { key: "PENDENTE", label: `Pendentes (${counts.pending})` },
            { key: "APROVADO", label: `Aprovados (${counts.approved})` },
            { key: "REJEITADO", label: `Rejeitados (${counts.rejected})` },
            { key: "ALL", label: "Todos" },
          ] as Array<{ key: FilterTab; label: string }>
        ).map((tab) => {
          const selected = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition-colors ${
                selected
                  ? "bg-[#EFF4FF] text-[#1D4ED8] font-semibold"
                  : "text-[#4B5563] font-medium hover:bg-[#F5F6FA] hover:text-[#111827]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {successMsg && (
        <div
          role="alert"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-700 flex items-center gap-2.5"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-700 flex items-center gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <PortalCard>
          <PortalTableSkeleton rows={5} cols={4} />
        </PortalCard>
      ) : items.length === 0 ? (
        <PortalCard className="border-dashed">
          <div className="py-10 text-center space-y-2">
            <Clock className="h-7 w-7 text-[#9CA3AF] mx-auto" />
            <p className="font-semibold text-sm text-[#111827]">
              Nenhum registro nesta fila
            </p>
            <p className="text-xs text-[#6B7280]">
              Não há cadastros de dependentes para o filtro selecionado.
            </p>
          </div>
        </PortalCard>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const badge =
              STATUS_BADGES[item.status] ?? STATUS_BADGES.PENDENTE;
            return (
              <PortalCard key={item.id} bodyClassName="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label={badge.label} variant={badge.variant} />
                      <StatusBadge
                        label={
                          RELATIONSHIP_LABELS[item.relationship] ??
                          item.relationship
                        }
                        variant="info"
                        dot={false}
                      />
                    </div>
                    <h2 className="font-semibold text-base text-[#111827] truncate">
                      {item.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4B5563]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#9CA3AF]" />
                        Nasc.: {formatUtcDate(item.birthDate)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <CreditCard className="h-3.5 w-3.5 text-[#9CA3AF]" />
                        CPF: {maskCpf(item.cpf)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.documentKey ? (
                      <button
                        type="button"
                        disabled={downloadingId === item.id}
                        onClick={() => handleDownloadDocument(item)}
                        className={PORTAL_SECONDARY_BTN}
                      >
                        {downloadingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>Baixar documento</span>
                      </button>
                    ) : (
                      <StatusBadge label="Sem anexo" variant="warning" dot={false} />
                    )}

                    <button
                      type="button"
                      onClick={() => openReviewModal(item, "APROVADO")}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Aprovar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openReviewModal(item, "REJEITADO")}
                      className={PORTAL_DANGER_BTN}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Rejeitar</span>
                    </button>
                  </div>
                </div>

                {/* Associate & Audit Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FAFBFD] border border-[#E6E8F0] p-3.5 rounded-xl">
                  <div className="space-y-0.5">
                    <span className="text-[11px] font-medium text-[#6B7280] block">
                      Associado titular
                    </span>
                    <p className="font-semibold text-[#111827]">
                      {item.user.name}
                    </p>
                    <p className="text-[#4B5563]">
                      {item.user.org || "Órgão n/d"} • Mat.{" "}
                      {item.user.matricula || "n/d"} • CPF{" "}
                      <span className="font-mono">{maskCpf(item.user.cpf)}</span>
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <span className="text-[11px] font-medium text-[#6B7280] block">
                      Última revisão
                    </span>
                    {item.reviewedBy ? (
                      <p className="text-[#4B5563] flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
                        <span>
                          {item.reviewedBy.name} ({item.reviewedBy.role}) em{" "}
                          {item.reviewedAt ? formatUtcDate(item.reviewedAt) : "---"}
                        </span>
                      </p>
                    ) : (
                      <p className="text-[#6B7280]">Aguardando primeira análise</p>
                    )}
                    {item.reviewNotes && (
                      <p className="text-rose-700 font-medium mt-1">
                        Obs.: {item.reviewNotes}
                      </p>
                    )}
                  </div>
                </div>
              </PortalCard>
            );
          })}
        </div>
      )}

      {/* Review Decision Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071A2D]/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-[#E6E8F0] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex items-center justify-between">
              <h2
                id="review-modal-title"
                className="font-semibold text-base text-[#111827]"
              >
                {decision === "APROVADO"
                  ? "Aprovar dependente"
                  : "Rejeitar dependente"}
              </h2>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReview} className="p-5 space-y-4">
              {modalError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <p className="text-sm text-[#4B5563] leading-relaxed">
                {decision === "APROVADO" ? (
                  <>
                    Confirma que a documentação de{" "}
                    <strong className="text-[#111827]">{reviewTarget.name}</strong>{" "}
                    foi conferida e aprova sua ativação na carteira digital de{" "}
                    <strong className="text-[#111827]">
                      {reviewTarget.user.name}
                    </strong>
                    ?
                  </>
                ) : (
                  <>
                    Informe ao associado{" "}
                    <strong className="text-[#111827]">
                      {reviewTarget.user.name}
                    </strong>{" "}
                    o motivo da rejeição para{" "}
                    <strong className="text-[#111827]">{reviewTarget.name}</strong>{" "}
                    (ex.: documento ilegível ou vínculo não comprovado).
                  </>
                )}
              </p>

              <div className="flex flex-col">
                <label htmlFor="review-notes" className={PORTAL_LABEL_CLS}>
                  {decision === "REJEITADO"
                    ? "Motivo da rejeição *"
                    : "Observação (opcional)"}
                </label>
                <textarea
                  id="review-notes"
                  rows={3}
                  maxLength={500}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  required={decision === "REJEITADO"}
                  placeholder={
                    decision === "REJEITADO"
                      ? "Descreva o que precisa ser corrigido no documento..."
                      : "Observação interna opcional..."
                  }
                  className="w-full rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#F0F1F6]">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  disabled={submitting}
                  className={PORTAL_SECONDARY_BTN}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={
                    decision === "APROVADO"
                      ? "inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors"
                      : PORTAL_DANGER_SOLID_BTN
                  }
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Salvando...</span>
                    </>
                  ) : decision === "APROVADO" ? (
                    "Confirmar aprovação"
                  ) : (
                    "Confirmar rejeição"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
