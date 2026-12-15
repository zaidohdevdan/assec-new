"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import type { Dependent, DependentRelationship } from "@/lib/types";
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
} from "lucide-react";

const MAX_DEPENDENTS = 10;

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

export default function DependentesPage() {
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
  const [active, setActive] = React.useState(true);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = React.useState<Dependent | null>(null);
  const [deleting, setDeleting] = React.useState(false);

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
    setActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (dep: Dependent) => {
    setEditing(dep);
    setName(dep.name);
    setRelationship(dep.relationship);
    setBirthDate(toInputDateValue(dep.birthDate));
    setCpf(dep.cpf ? formatCpfInput(dep.cpf) : "");
    setActive(dep.active);
    setFormError(null);
    setModalOpen(true);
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

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        relationship,
        birthDate,
        cpf: cpf.trim() ? cpf.trim() : null,
        ...(editing ? { active } : {}),
      };

      const url = editing
        ? `/dependents/me/${editing.id}`
        : "/dependents/me";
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
          ? "Dados do dependente atualizados com sucesso!"
          : "Dependente cadastrado com sucesso!"
      );
      setTimeout(() => setSuccessMsg(null), 4000);
      await loadDependents();
    } catch {
      setFormError("Erro de conexão com o servidor.");
    } finally {
      setSubmitting(false);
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
    <div className="space-y-6 sm:space-y-8 animate-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h1 className="font-serif font-bold text-2xl sm:text-3xl text-primary flex items-center gap-2.5">
            <Users className="h-7 w-7 text-accent-dark shrink-0" />
            <span>Meus Dependentes</span>
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Gerencie cônjuge, filhos e familiares vinculados para utilização de
            convênios e benefícios da ASSEC.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center">
          <span className="text-xs font-bold uppercase tracking-wider px-3 py-1.5 rounded-full bg-primary/5 text-primary border border-primary/10">
            {dependents.length} / {MAX_DEPENDENTS}
          </span>
          <Button
            onClick={openCreateModal}
            disabled={limitReached}
            className="bg-accent text-primary hover:bg-accent-light font-bold text-xs uppercase tracking-widest px-4 py-2.5 shadow border-none disabled:opacity-50"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Adicionar Dependente
          </Button>
        </div>
      </div>

      {/* Feedback Alerts */}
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

      {/* Privacy Notice */}
      <Card className="p-4 bg-primary/5 border border-primary/10 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-accent-dark shrink-0 mt-0.5" />
        <p className="text-xs text-text-secondary leading-relaxed">
          Os dependentes ativos aparecem como vínculo autorizado no validador da
          sua Carteira Digital. Por conformidade com a LGPD, documentos pessoais
          como CPF e data de nascimento nunca são exibidos publicamente na
          validação por QR Code.
        </p>
      </Card>

      {/* Content */}
      {loading ? (
        <Card className="p-10 flex flex-col items-center justify-center gap-3 text-text-secondary">
          <Loader2 className="h-8 w-8 animate-spin text-accent-dark" />
          <span className="text-sm">Carregando dependentes...</span>
        </Card>
      ) : dependents.length === 0 ? (
        <Card className="p-8 sm:p-12 text-center space-y-4 border-dashed border-2 border-gray-200">
          <div className="mx-auto p-3.5 rounded-full bg-accent/10 text-accent-dark w-fit">
            <Users className="h-9 w-9" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-serif font-bold text-lg text-primary">
              Nenhum dependente cadastrado
            </h2>
            <p className="text-xs sm:text-sm text-text-secondary">
              Cadastre seus familiares para estender os descontos em saúde,
              educação, pousadas e convênios da associação.
            </p>
          </div>
          <Button
            onClick={openCreateModal}
            className="bg-primary text-white hover:bg-primary-light font-bold text-xs uppercase tracking-widest px-5 py-2.5"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Cadastrar Primeiro Dependente
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {dependents.map((dep) => (
            <Card
              key={dep.id}
              className="p-5 flex flex-col justify-between gap-4 border border-gray-200/80 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-block text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-accent/15 text-primary border border-accent/30 mb-1.5">
                      {RELATIONSHIP_LABELS[dep.relationship] ?? dep.relationship}
                    </span>
                    <h3 className="font-serif font-bold text-base sm:text-lg text-primary truncate">
                      {dep.name}
                    </h3>
                  </div>

                  <span
                    className={`shrink-0 text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                      dep.active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {dep.active ? "Ativo" : "Inativo"}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100 text-xs">
                  <div className="flex items-center gap-1.5 text-text-secondary">
                    <Calendar className="h-3.5 w-3.5 text-text-muted shrink-0" />
                    <span>{formatBirthDateDisplay(dep.birthDate)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-text-secondary font-mono">
                    <CreditCard className="h-3.5 w-3.5 text-text-muted shrink-0" />
                    <span>{maskCpfDisplay(dep.cpf)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(dep)}
                  className="text-xs font-semibold"
                >
                  <Pencil className="h-3.5 w-3.5 mr-1.5" />
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDeleteTarget(dep)}
                  className="text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                  Remover
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal Adicionar / Editar */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dependent-modal-title"
        >
          <Card className="w-full max-w-md bg-white p-6 shadow-2xl space-y-5 relative animate-none">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h2
                id="dependent-modal-title"
                className="font-serif font-bold text-lg text-primary"
              >
                {editing ? "Editar Dependente" : "Cadastrar Dependente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-md text-text-muted hover:text-primary hover:bg-gray-100 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded text-xs text-red-700 flex items-start gap-2"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <Input
                id="dep-name"
                label="Nome Completo *"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Maria da Silva"
                maxLength={120}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5 w-full">
                  <label
                    htmlFor="dep-relationship"
                    className="text-sm font-semibold text-text-primary"
                  >
                    Parentesco *
                  </label>
                  <select
                    id="dep-relationship"
                    value={relationship}
                    onChange={(e) =>
                      setRelationship(e.target.value as DependentRelationship)
                    }
                    className="flex h-10 w-full rounded-md border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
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

              {editing && (
                <label className="flex items-center gap-2.5 text-xs font-semibold text-text-primary cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-accent"
                  />
                  <span>Dependente ativo para uso nos convênios</span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-primary text-white hover:bg-primary-light font-bold text-xs uppercase tracking-widest"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      Salvando...
                    </>
                  ) : editing ? (
                    "Salvar Alterações"
                  ) : (
                    "Cadastrar"
                  )}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Modal Confirmar Exclusão */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dependent-title"
        >
          <Card className="w-full max-w-sm bg-white p-6 shadow-2xl space-y-4">
            <h2
              id="delete-dependent-title"
              className="font-serif font-bold text-lg text-primary"
            >
              Remover Dependente
            </h2>
            <p className="text-sm text-text-secondary leading-relaxed">
              Deseja realmente remover{" "}
              <strong className="text-primary">{deleteTarget.name}</strong> da
              sua lista de dependentes? Esta ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="bg-red-600 text-white hover:bg-red-700 font-bold text-xs uppercase tracking-widest"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    Removendo...
                  </>
                ) : (
                  "Remover"
                )}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
