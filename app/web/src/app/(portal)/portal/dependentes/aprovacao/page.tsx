"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { usePortalUser } from "../../../PortalUserContext";
import type {
  DependentRelationship,
  DependentReviewItem,
  DependentReviewQueueResponse,
  DependentStatus,
} from "@/lib/types";
import {
  ShieldCheck,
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
  { label: string; className: string }
> = {
  PENDENTE: {
    label: "Pendente",
    className: "bg-amber-100 text-amber-800 border border-amber-200",
  },
  APROVADO: {
    label: "Aprovado",
    className: "bg-emerald-100 text-emerald-800 border border-emerald-200",
  },
  REJEITADO: {
    label: "Rejeitado",
    className: "bg-red-100 text-red-800 border border-red-200",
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
      <Card className="p-8 max-w-lg mx-auto text-center space-y-4 border-t-4 border-t-red-500">
        <div className="mx-auto p-3 rounded-full bg-red-100 text-red-700 w-fit">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h1 className="font-serif font-bold text-xl text-primary">
          Acesso Restrito
        </h1>
        <p className="text-sm text-text-secondary">
          Apenas perfis de Administração, Presidência ou Editoria podem aprovar
          ou rejeitar dependentes.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8 animate-none">
      {/* Header */}
      <div>
        <h1 className="font-serif font-bold text-2xl sm:text-3xl text-primary flex items-center gap-2.5">
          <ShieldCheck className="h-7 w-7 text-accent-dark shrink-0" />
          <span>Aprovação de Dependentes</span>
        </h1>
        <p className="text-sm text-text-secondary mt-1">
          Confira a documentação comprobatória enviada pelos associados antes de
          ativar os dependentes na carteira digital.
        </p>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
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
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors ${
                selected
                  ? "bg-primary text-white shadow-sm"
                  : "bg-white text-text-secondary border border-gray-200 hover:bg-gray-50"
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
          className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700 flex items-center gap-2"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 flex items-center gap-2"
        >
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <Card className="p-10 flex flex-col items-center justify-center gap-3 text-text-secondary">
          <Loader2 className="h-8 w-8 animate-spin text-accent-dark" />
          <span className="text-sm">Carregando solicitações...</span>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-10 text-center space-y-2 border-dashed border-2 border-gray-200">
          <Clock className="h-8 w-8 text-text-muted mx-auto" />
          <p className="font-serif font-bold text-primary">
            Nenhum registro nesta fila
          </p>
          <p className="text-xs text-text-secondary">
            Não há cadastros de dependentes para o filtro selecionado.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const badge =
              STATUS_BADGES[item.status] ?? STATUS_BADGES.PENDENTE;
            return (
              <Card
                key={item.id}
                className="p-5 border border-gray-200/80 shadow-sm space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-accent/15 text-primary border border-accent/30">
                        {RELATIONSHIP_LABELS[item.relationship] ??
                          item.relationship}
                      </span>
                    </div>
                    <h2 className="font-serif font-bold text-lg text-primary truncate">
                      {item.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-secondary">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-text-muted" />
                        Nasc.: {formatUtcDate(item.birthDate)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <CreditCard className="h-3.5 w-3.5 text-text-muted" />
                        CPF: {maskCpf(item.cpf)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.documentKey ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={downloadingId === item.id}
                        onClick={() => handleDownloadDocument(item)}
                        className="text-xs font-semibold"
                      >
                        {downloadingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Baixar Documento
                      </Button>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded">
                        Sem anexo
                      </span>
                    )}

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openReviewModal(item, "APROVADO")}
                      className="bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                      Aprovar
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openReviewModal(item, "REJEITADO")}
                      className="text-xs font-bold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1.5" />
                      Rejeitar
                    </Button>
                  </div>
                </div>

                {/* Associate & Audit Metadata */}
                <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-gray-50/70 p-3 rounded-lg">
                  <div className="space-y-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                      Associado Titular
                    </span>
                    <p className="font-semibold text-primary">
                      {item.user.name}
                    </p>
                    <p className="text-text-secondary">
                      {item.user.org || "Órgão n/d"} • Mat.{" "}
                      {item.user.matricula || "n/d"} • CPF{" "}
                      <span className="font-mono">{maskCpf(item.user.cpf)}</span>
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                      Última Revisão
                    </span>
                    {item.reviewedBy ? (
                      <p className="text-text-secondary flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>
                          {item.reviewedBy.name} ({item.reviewedBy.role}) em{" "}
                          {item.reviewedAt ? formatUtcDate(item.reviewedAt) : "---"}
                        </span>
                      </p>
                    ) : (
                      <p className="text-text-muted">Aguardando primeira análise</p>
                    )}
                    {item.reviewNotes && (
                      <p className="text-red-700 font-medium mt-1">
                        Obs.: {item.reviewNotes}
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Review Decision Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <Card className="w-full max-w-md bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h2
                id="review-modal-title"
                className="font-serif font-bold text-lg text-primary"
              >
                {decision === "APROVADO"
                  ? "Aprovar Dependente"
                  : "Rejeitar Dependente"}
              </h2>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                aria-label="Fechar"
                className="p-1.5 rounded-md text-text-muted hover:text-primary hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmReview} className="space-y-4">
              <p className="text-sm text-text-secondary leading-relaxed">
                {decision === "APROVADO" ? (
                  <>
                    Confirma que a documentação de{" "}
                    <strong className="text-primary">{reviewTarget.name}</strong>{" "}
                    foi conferida e aprova sua ativação na carteira digital de{" "}
                    <strong className="text-primary">
                      {reviewTarget.user.name}
                    </strong>
                    ?
                  </>
                ) : (
                  <>
                    Informe ao associado{" "}
                    <strong className="text-primary">
                      {reviewTarget.user.name}
                    </strong>{" "}
                    o motivo da rejeição para{" "}
                    <strong className="text-primary">{reviewTarget.name}</strong>{" "}
                    (ex.: documento ilegível ou vínculo não comprovado).
                  </>
                )}
              </p>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="review-notes"
                  className="text-sm font-semibold text-text-primary"
                >
                  {decision === "REJEITADO"
                    ? "Motivo da Rejeição *"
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
                  className="w-full rounded-md border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReviewTarget(null)}
                  disabled={submitting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className={
                    decision === "APROVADO"
                      ? "bg-emerald-600 text-white hover:bg-emerald-700 font-bold text-xs uppercase tracking-widest"
                      : "bg-red-600 text-white hover:bg-red-700 font-bold text-xs uppercase tracking-widest"
                  }
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      Salvando...
                    </>
                  ) : decision === "APROVADO" ? (
                    "Confirmar Aprovação"
                  ) : (
                    "Confirmar Rejeição"
                  )}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
