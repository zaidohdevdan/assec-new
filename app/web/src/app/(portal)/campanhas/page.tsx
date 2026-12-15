"use client";

import * as React from "react";
import Link from "next/link";
import { apiFetch, apiFetchJson } from "@/lib/api";
import { toast } from "sonner";
import { Plus, X, Copy, Check, ExternalLink, Download, Megaphone } from "lucide-react";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

interface Campaign {
  id: string;
  name: string;
  slug: string;
  description?: string;
  expiresAt: string;
  active: boolean;
  maxSubmissions?: number;
  _count: { preRegistrations: number };
}

interface CreateForm {
  name: string;
  slug: string;
  description: string;
  expiresAt: string;
  maxSubmissions: string;
}

export default function AdminCampanhasPage() {
  const [campaigns, setCampaigns] = React.useState<Campaign[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [creating, setCreating] = React.useState(false);
  const [showForm, setShowForm] = React.useState(false);
  const [form, setForm] = React.useState<CreateForm>({
    name: "",
    slug: "",
    description: "",
    expiresAt: "",
    maxSubmissions: "",
  });
  const [formError, setFormError] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopyLink = (slug: string, id: string) => {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://assecce.com.br';
    const link = `${base}/campanha/${slug}`;
    navigator.clipboard.writeText(link);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };


  const loadCampaigns = React.useCallback(async () => {
    try {
      const data = await apiFetchJson<Campaign[]>("/campaign/admin");
      setCampaigns(data);
    } catch {
      // handled by empty state
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFormError(null);
    try {
      await apiFetchJson("/campaign/admin", {
        method: "POST",
        body: JSON.stringify({
          name: form.name,
          slug: form.slug,
          description: form.description || undefined,
          expiresAt: new Date(form.expiresAt).toISOString(),
          maxSubmissions: form.maxSubmissions
            ? parseInt(form.maxSubmissions)
            : undefined,
        }),
      });
      setShowForm(false);
      setForm({ name: "", slug: "", description: "", expiresAt: "", maxSubmissions: "" });
      await loadCampaigns();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Erro ao criar campanha");
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (id: string, active: boolean) => {
    try {
      await apiFetch(`/campaign/admin/${id}/toggle`, {
        method: "PATCH",
        body: JSON.stringify({ active: !active }),
      });
      await loadCampaigns();
    } catch {
      toast.error("Erro ao alterar status da campanha");
    }
  };

  const handleExport = (id: string) => {
    // Abre CSV diretamente via window para forçar download com cookie de sessão
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    window.open(`${base}/campaign/admin/${id}/export`, "_blank");
  };

  const isExpired = (expiresAt: string) => new Date(expiresAt) < new Date();

  const slugify = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Campanhas de captação"
        description="Gerencie links personalizados de captação e acompanhe pré-cadastros de potenciais associados."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Campanhas" },
        ]}
        actions={
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className={showForm ? PORTAL_SECONDARY_BTN : PORTAL_PRIMARY_BTN}
          >
            {showForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Cancelar</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Nova campanha</span>
              </>
            )}
          </button>
        }
      />

      {/* Create Form */}
      {showForm && (
        <PortalCard
          title="Nova campanha"
          description="Defina o endereço público e prazo de recebimento de cadastros"
          icon={<Megaphone className="h-4 w-4 text-[#1D4ED8]" />}
        >
          <form onSubmit={handleCreate} className="space-y-4">
            {formError && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs sm:text-sm text-rose-700">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={PORTAL_LABEL_CLS}>Nome da campanha *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setForm((f) => ({
                      ...f,
                      name,
                      slug: slugify(name),
                    }));
                  }}
                  placeholder="Ex: Captação WhatsApp 2026"
                  className={PORTAL_INPUT_CLS}
                />
              </div>
              <div>
                <label className={PORTAL_LABEL_CLS}>Slug (URL) *</label>
                <input
                  required
                  pattern="^[a-z0-9-]+$"
                  value={form.slug}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, slug: e.target.value }))
                  }
                  placeholder="captacao-2026"
                  className={`${PORTAL_INPUT_CLS} font-mono`}
                />
                <p className="text-xs text-[#6B7280] mt-1">
                  Link:{" "}
                  <span className="font-mono text-[#1D4ED8]">
                    assecce.com.br/campanha/{form.slug || "slug"}
                  </span>
                </p>
              </div>
              <div>
                <label className={PORTAL_LABEL_CLS}>Data de expiração *</label>
                <input
                  required
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, expiresAt: e.target.value }))
                  }
                  className={PORTAL_INPUT_CLS}
                />
              </div>
              <div>
                <label className={PORTAL_LABEL_CLS}>
                  Limite de cadastros (opcional)
                </label>
                <input
                  type="number"
                  min="1"
                  value={form.maxSubmissions}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maxSubmissions: e.target.value }))
                  }
                  placeholder="Ex: 9000 (vazio = sem limite)"
                  className={PORTAL_INPUT_CLS}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={PORTAL_LABEL_CLS}>Descrição (opcional)</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  placeholder="Descrição interna para identificação"
                  className="w-full px-3 py-2 border border-[#D8DCE6] bg-white text-[#111827] rounded-lg text-sm focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end pt-3 border-t border-[#F0F1F6]">
              <button
                type="submit"
                disabled={creating}
                className={PORTAL_PRIMARY_BTN}
              >
                {creating ? "Criando..." : "Criar campanha"}
              </button>
            </div>
          </form>
        </PortalCard>
      )}

      {/* Campaigns list */}
      {loading ? (
        <PortalCard>
          <PortalTableSkeleton rows={4} cols={4} />
        </PortalCard>
      ) : campaigns.length === 0 ? (
        <PortalCard className="border-dashed">
          <div className="text-center py-12 space-y-3">
            <p className="text-[#6B7280] text-sm">
              Nenhuma campanha criada ainda.
            </p>
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className={PORTAL_PRIMARY_BTN}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Criar primeira campanha</span>
            </button>
          </div>
        </PortalCard>
      ) : (
        <div className="space-y-4">
          {campaigns.map((c) => {
            const expired = isExpired(c.expiresAt);
            const statusLabel = !c.active
              ? "Inativa"
              : expired
              ? "Expirada"
              : "Ativa";
            const statusVariant = !c.active
              ? "neutral"
              : expired
              ? "warning"
              : "success";

            return (
              <PortalCard key={c.id} bodyClassName="p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-semibold text-base text-[#111827]">
                        {c.name}
                      </h3>
                      <StatusBadge label={statusLabel} variant={statusVariant} />
                    </div>
                    {c.description && (
                      <p className="text-xs text-[#6B7280]">{c.description}</p>
                    )}
                    <div className="flex items-center gap-2 flex-wrap">
                      <a
                        href={`/campanha/${c.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-mono text-[#1D4ED8] hover:underline inline-flex items-center gap-1"
                      >
                        <span>assecce.com.br/campanha/{c.slug}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyLink(c.slug, c.id)}
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md font-medium border transition-colors ${
                          copiedId === c.id
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-[#F5F6FA] text-[#4B5563] border-[#E6E8F0] hover:bg-[#ECEEF4]"
                        }`}
                      >
                        {copiedId === c.id ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-[#6B7280] pt-0.5">
                      <span>
                        <strong className="text-[#111827] tabular-nums">
                          {c._count.preRegistrations}
                        </strong>{" "}
                        pré-cadastros
                        {c.maxSubmissions && ` / ${c.maxSubmissions}`}
                      </span>
                      <span>
                        Expira:{" "}
                        <strong
                          className={
                            expired ? "text-amber-700" : "text-[#111827]"
                          }
                        >
                          {new Date(c.expiresAt).toLocaleString("pt-BR")}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Link
                      href={`/campanhas/${c.id}`}
                      className={PORTAL_SECONDARY_BTN}
                    >
                      Ver cadastros
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleExport(c.id)}
                      className={PORTAL_SECONDARY_BTN}
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggle(c.id, c.active)}
                      className={
                        c.active ? PORTAL_DANGER_BTN : PORTAL_PRIMARY_BTN
                      }
                    >
                      {c.active ? "Desativar" : "Ativar"}
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                {c.maxSubmissions && (
                  <div className="mt-4 pt-3 border-t border-[#F0F1F6]">
                    <div className="flex justify-between text-xs text-[#6B7280] mb-1.5">
                      <span>Progresso de vagas</span>
                      <span className="font-medium text-[#111827] tabular-nums">
                        {Math.round(
                          (c._count.preRegistrations / c.maxSubmissions) * 100
                        )}
                        %
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#ECEEF4] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#1D4ED8] rounded-full transition-all"
                        style={{
                          width: `${Math.min(
                            (c._count.preRegistrations / c.maxSubmissions) * 100,
                            100
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </PortalCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
