"use client";

import * as React from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { compressImage } from "@/lib/image";
import { usePortalUser } from "../../PortalUserContext";
import type {
  Dependent,
  DependentRelationship,
  DependentStatus,
} from "@/lib/types";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Calendar,
  CreditCard,
  FileUp,
  FileText,
  Download,
  Lock,
  ArrowRight,
} from "lucide-react";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_BTN,
  PORTAL_DANGER_SOLID_BTN,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
  type StatusBadgeVariant,
} from "@/components/portal/ui";

const MAX_DEPENDENTS = 10;
const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB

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

const RELATIONSHIP_OPTIONS: DependentRelationship[] = [
  "CONJUGE",
  "COMPANHEIRO",
  "FILHO",
  "FILHA",
  "ENTEADO",
  "PAI",
  "MAE",
  "OUTRO",
];

const STATUS_BADGES: Record<
  DependentStatus,
  { label: string; variant: StatusBadgeVariant }
> = {
  PENDENTE: {
    label: "Aguardando aprovação",
    variant: "warning",
  },
  APROVADO: {
    label: "Aprovado e ativo",
    variant: "success",
  },
  REJEITADO: {
    label: "Rejeitado",
    variant: "danger",
  },
};

function formatCpfInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

function maskCpfDisplay(cpf: string | null): string {
  if (!cpf) return "Não informado";
  const digits = cpf.replace(/\D/g, "");
  if (digits.length !== 11) return "***";
  return `***.***.${digits.substring(6, 9)}-**`;
}

function toInputDateValue(iso: string): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

function formatBirthDateDisplay(iso: string): string {
  if (!iso) return "---";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "---";
  return parsed.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

function readPdfAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Não foi possível ler o arquivo PDF."));
      }
    };
    reader.onerror = () => reject(new Error("Erro ao ler o arquivo selecionado."));
    reader.readAsDataURL(file);
  });
}

export default function DependentesPage() {
  const { user } = usePortalUser();
  const isReviewer =
    user?.role === "ADMIN" ||
    user?.role === "PRESIDENT" ||
    user?.role === "EDITOR";

  const [dependents, setDependents] = React.useState<Dependent[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Add/Edit Modal State
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Dependent | null>(null);
  const [name, setName] = React.useState("");
  const [relationship, setRelationship] =
    React.useState<DependentRelationship>("CONJUGE");
  const [birthDate, setBirthDate] = React.useState("");
  const [cpf, setCpf] = React.useState("");
  const [documentDataUrl, setDocumentDataUrl] = React.useState<string>("");
  const [documentLabel, setDocumentLabel] = React.useState<string>("");
  const [processingFile, setProcessingFile] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = React.useState<Dependent | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const loadDependents = React.useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await apiFetch("/dependents/me");
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.message ?? "Não foi possível carregar os dependentes.");
        return;
      }
      const data = (await res.json()) as Dependent[];
      setDependents(data);
    } catch {
      setErrorMsg("Erro de conexão ao carregar dependentes.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDependents();
  }, [loadDependents]);

  const openCreateModal = () => {
    setEditing(null);
    setName("");
    setRelationship("CONJUGE");
    setBirthDate("");
    setCpf("");
    setDocumentDataUrl("");
    setDocumentLabel("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (dep: Dependent) => {
    setEditing(dep);
    setName(dep.name);
    setRelationship(dep.relationship);
    setBirthDate(toInputDateValue(dep.birthDate));
    setCpf(dep.cpf ? formatCpfInput(dep.cpf) : "");
    setDocumentDataUrl("");
    setDocumentLabel(
      dep.documentKey ? "Documento atual anexado (envie outro para substituir)" : ""
    );
    setFormError(null);
    setModalOpen(true);
  };

  const handleDocumentChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFormError(null);

    const isPdf = file.type === "application/pdf";
    const isImage = ["image/png", "image/jpeg", "image/webp"].includes(
      file.type
    );

    if (!isPdf && !isImage) {
      setFormError(
        "Formato inválido. Envie apenas arquivo PDF, PNG, JPEG ou WebP."
      );
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setFormError("Arquivo muito grande. Selecione um arquivo de até 10 MB.");
      return;
    }

    setProcessingFile(true);
    try {
      if (isPdf) {
        if (file.size > MAX_DOC_BYTES) {
          setFormError("O PDF comprobatório deve ter no máximo 5 MB.");
          return;
        }
        const pdfUrl = await readPdfAsDataUrl(file);
        setDocumentDataUrl(pdfUrl);
        setDocumentLabel(
          `${file.name} (${(file.size / 1024).toFixed(0)} KB)`
        );
      } else {
        const compressed = await compressImage(file, {
          maxWidth: 1600,
          maxHeight: 1600,
          quality: 0.85,
          format: "image/webp",
        });
        setDocumentDataUrl(compressed);
        setDocumentLabel(`${file.name} (otimizada em WebP)`);
      }
    } catch (err) {
      setFormError(
        (err as Error).message || "Erro ao processar documento comprobatório."
      );
    } finally {
      setProcessingFile(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError("Informe o nome completo do dependente.");
      return;
    }
    if (!birthDate) {
      setFormError("Informe a data de nascimento.");
      return;
    }
    if (!editing && !documentDataUrl) {
      setFormError(
        "Anexe o documento comprobatório (certidão, RG ou documento oficial em PDF ou imagem)."
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        relationship,
        birthDate,
        cpf: cpf.trim() ? cpf.trim() : null,
      };
      if (documentDataUrl) {
        payload.documentDataUrl = documentDataUrl;
      }

      const url = editing ? `/dependents/me/${editing.id}` : "/dependents/me";
      const method = editing ? "PATCH" : "POST";

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        const msg = Array.isArray(err?.errors)
          ? err.errors.join(" ")
          : err?.message ?? "Não foi possível salvar o dependente.";
        setFormError(msg);
        return;
      }

      setModalOpen(false);
      setSuccessMsg(
        editing
          ? "Dependente atualizado e reenviado para análise da equipe."
          : "Dependente cadastrado! Aguarde a análise da documentação pela administração."
      );
      setTimeout(() => setSuccessMsg(null), 5000);
      await loadDependents();
    } catch {
      setFormError("Erro de conexão com o servidor.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadDocument = async (dep: Dependent) => {
    setDownloadingId(dep.id);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/dependents/${dep.id}/document`);
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.message ?? "Não foi possível baixar o documento.");
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const ext =
        dep.documentMimeType === "application/pdf"
          ? "pdf"
          : dep.documentMimeType === "image/png"
          ? "png"
          : dep.documentMimeType === "image/jpeg"
          ? "jpg"
          : "webp";
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `documento-${dep.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${ext}`;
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

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/dependents/me/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setErrorMsg(err?.message ?? "Não foi possível remover o dependente.");
        return;
      }
      setDeleteTarget(null);
      setSuccessMsg("Dependente removido com sucesso.");
      setTimeout(() => setSuccessMsg(null), 4000);
      await loadDependents();
    } catch {
      setErrorMsg("Erro de conexão ao remover dependente.");
    } finally {
      setDeleting(false);
    }
  };

  const limitReached = dependents.length >= MAX_DEPENDENTS;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Meus dependentes"
        description="Cadastre seus familiares enviando a documentação comprobatória para validação e liberação nos convênios da ASSEC."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Meus dependentes" },
        ]}
        badge={
          <StatusBadge
            label={`${dependents.length} / ${MAX_DEPENDENTS} cadastrados`}
            variant="info"
            dot={false}
          />
        }
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            disabled={limitReached}
            className={PORTAL_PRIMARY_BTN}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Adicionar dependente</span>
          </button>
        }
      />

      {/* Reviewer Shortcut Banner */}
      {isReviewer && (
        <PortalCard bodyClassName="px-5 py-3.5 bg-[#EFF4FF]/60">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#111827]">
              <ShieldCheck className="h-4 w-4 text-[#1D4ED8] shrink-0" />
              <span>
                <strong>Perfil de revisão:</strong> você pode analisar documentos
                e aprovar dependentes solicitados pelos associados.
              </span>
            </div>
            <Link
              href="/portal/dependentes/aprovacao"
              className={PORTAL_SECONDARY_BTN}
            >
              <span>Ir para aprovações</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </PortalCard>
      )}

      {/* Feedback Alerts */}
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

      {/* Privacy & Verification Notice */}
      <PortalCard bodyClassName="px-5 py-3.5 bg-[#FAFBFD]">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-4 w-4 text-[#1D4ED8] shrink-0 mt-0.5" />
          <p className="text-xs text-[#4B5563] leading-relaxed">
            Após o envio da documentação (certidão de nascimento, casamento,
            união estável ou documento oficial), nossa equipe valida o vínculo.
            Apenas dependentes aprovados aparecem como autorizados na sua
            Carteira Digital, sempre sem expor CPF ou data de nascimento
            publicamente.
          </p>
        </div>
      </PortalCard>

      {/* Content */}
      {loading ? (
        <PortalCard>
          <PortalTableSkeleton rows={4} cols={3} />
        </PortalCard>
      ) : dependents.length === 0 ? (
        <PortalCard className="border-dashed">
          <div className="py-10 text-center space-y-3 max-w-md mx-auto">
            <div className="mx-auto h-11 w-11 rounded-xl bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-semibold text-base text-[#111827]">
                Nenhum dependente cadastrado
              </h2>
              <p className="text-xs sm:text-sm text-[#6B7280]">
                Cadastre seus familiares anexando um comprovante para estender
                os descontos em saúde, educação, pousadas e convênios.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={openCreateModal}
                className={PORTAL_PRIMARY_BTN}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Cadastrar primeiro dependente</span>
              </button>
            </div>
          </div>
        </PortalCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dependents.map((dep) => {
            const badge = STATUS_BADGES[dep.status] ?? STATUS_BADGES.PENDENTE;
            return (
              <PortalCard
                key={dep.id}
                bodyClassName="p-5 flex flex-col justify-between gap-4 h-full"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <StatusBadge
                        label={
                          RELATIONSHIP_LABELS[dep.relationship] ??
                          dep.relationship
                        }
                        variant="info"
                        dot={false}
                        className="mb-1.5"
                      />
                      <h3 className="font-semibold text-base text-[#111827] truncate">
                        {dep.name}
                      </h3>
                    </div>

                    <StatusBadge label={badge.label} variant={badge.variant} />
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-[#F0F1F6] text-xs text-[#4B5563]">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#9CA3AF] shrink-0" />
                      <span>{formatBirthDateDisplay(dep.birthDate)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono">
                      <CreditCard className="h-3.5 w-3.5 text-[#9CA3AF] shrink-0" />
                      <span>{maskCpfDisplay(dep.cpf)}</span>
                    </div>
                  </div>

                  {dep.status === "REJEITADO" && dep.reviewNotes && (
                    <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-0.5">
                      <p className="font-semibold text-[11px]">
                        Motivo da rejeição:
                      </p>
                      <p>{dep.reviewNotes}</p>
                    </div>
                  )}

                  {dep.status === "APROVADO" && (
                    <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Cadastro validado e bloqueado para edição direta.
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#F0F1F6]">
                  {dep.documentKey && (
                    <button
                      type="button"
                      disabled={downloadingId === dep.id}
                      onClick={() => handleDownloadDocument(dep)}
                      className={PORTAL_SECONDARY_BTN}
                    >
                      {downloadingId === dep.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      <span>Documento</span>
                    </button>
                  )}

                  {dep.status !== "APROVADO" && (
                    <button
                      type="button"
                      onClick={() => openEditModal(dep)}
                      className={PORTAL_SECONDARY_BTN}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>
                        {dep.status === "REJEITADO"
                          ? "Corrigir e reenviar"
                          : "Editar"}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(dep)}
                    className={PORTAL_DANGER_BTN}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remover</span>
                  </button>
                </div>
              </PortalCard>
            );
          })}
        </div>
      )}

      {/* Modal Adicionar / Editar */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071A2D]/45 backdrop-blur-[2px] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dependent-modal-title"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-[#E6E8F0] shadow-xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex items-center justify-between">
              <h2
                id="dependent-modal-title"
                className="font-semibold text-base text-[#111827]"
              >
                {editing
                  ? editing.status === "REJEITADO"
                    ? "Corrigir e reenviar dependente"
                    : "Editar dependente"
                  : "Cadastrar dependente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <Input
                id="dep-name"
                label="Nome completo *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Maria da Silva"
                maxLength={120}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col w-full">
                  <label htmlFor="dep-relationship" className={PORTAL_LABEL_CLS}>
                    Parentesco *
                  </label>
                  <select
                    id="dep-relationship"
                    value={relationship}
                    onChange={(e) =>
                      setRelationship(e.target.value as DependentRelationship)
                    }
                    className={PORTAL_SELECT_CLS}
                  >
                    {RELATIONSHIP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {RELATIONSHIP_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                </div>

                <Input
                  id="dep-birthdate"
                  label="Nascimento *"
                  type="date"
                  value={birthDate}
                  max={new Date().toISOString().slice(0, 10)}
                  min="1900-01-01"
                  onChange={(e) => setBirthDate(e.target.value)}
                  required
                />
              </div>

              <Input
                id="dep-cpf"
                label="CPF (opcional)"
                value={cpf}
                onChange={(e) => setCpf(formatCpfInput(e.target.value))}
                placeholder="000.000.000-00"
                inputMode="numeric"
                maxLength={14}
              />

              {/* Supporting Document Upload */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[#374151]">
                  Documento comprobatório {editing ? "(opcional para alterar)" : "*"}
                </span>
                <p className="text-xs text-[#6B7280] leading-snug">
                  Certidão de nascimento/casamento ou documento oficial com
                  vínculo (PDF, PNG, JPEG ou WebP — máx. 5 MB).
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleDocumentChange}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingFile}
                  className="w-full rounded-xl border border-dashed border-[#D8DCE6] hover:border-[#1D4ED8] bg-[#FAFBFD] hover:bg-[#EFF4FF]/40 p-4 text-center transition-colors flex flex-col items-center gap-1.5"
                >
                  {processingFile ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
                  ) : documentDataUrl ? (
                    <FileText className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <FileUp className="h-5 w-5 text-[#1D4ED8]" />
                  )}
                  <span className="text-xs font-medium text-[#111827]">
                    {processingFile
                      ? "Processando arquivo..."
                      : documentLabel || "Clique para selecionar PDF ou imagem"}
                  </span>
                </button>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#F0F1F6]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                  className={PORTAL_SECONDARY_BTN}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || processingFile}
                  className={PORTAL_PRIMARY_BTN}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Enviando...</span>
                    </>
                  ) : editing ? (
                    "Reenviar para análise"
                  ) : (
                    "Enviar cadastro"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Exclusão */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071A2D]/45 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dependent-title"
        >
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#E6E8F0] shadow-xl overflow-hidden">
            <div className="p-5 space-y-2">
              <h2
                id="delete-dependent-title"
                className="font-semibold text-base text-[#111827]"
              >
                Remover dependente
              </h2>
              <p className="text-sm text-[#4B5563] leading-relaxed">
                Deseja realmente remover{" "}
                <strong className="text-[#111827]">{deleteTarget.name}</strong> e
                seu documento comprobatório? Esta ação não pode ser desfeita.
              </p>
            </div>
            <div className="px-5 py-3.5 bg-[#FAFBFD] border-t border-[#F0F1F6] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className={PORTAL_SECONDARY_BTN}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className={PORTAL_DANGER_SOLID_BTN}
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Removendo...</span>
                  </>
                ) : (
                  "Remover"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
