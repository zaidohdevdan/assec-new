"use client";

import * as React from "react";
import { apiFetch, apiFetchJson } from "@/lib/api";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, Search } from "lucide-react";
import {
  PortalPageHeader,
  PortalCard,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
} from "@/components/portal/ui";

type Status = "PENDENTE" | "CONTATADO" | "CONVERTIDO" | "REJEITADO";

interface Registration {
  id: string;
  nome: string;
  cpf: string;
  email?: string;
  telefone: string;
  orgao?: string;
  matricula?: string;
  status: Status;
  createdAt: string;
  ipAddress?: string;
}

interface Campaign {
  id: string;
  name: string;
  slug: string;
  expiresAt: string;
  active: boolean;
}

interface PageData {
  campaign: Campaign;
  registrations: Registration[];
}

const STATUS_LABELS: Record<Status, string> = {
  PENDENTE: "Pendente",
  CONTATADO: "Contatado",
  CONVERTIDO: "Convertido",
  REJEITADO: "Rejeitado",
};

const STATUS_COLORS: Record<Status, string> = {
  PENDENTE: "bg-yellow-100 text-yellow-800",
  CONTATADO: "bg-blue-100 text-blue-700",
  CONVERTIDO: "bg-green-100 text-green-700",
  REJEITADO: "bg-red-100 text-red-700",
};

function formatCPF(cpf: string) {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

function formatPhone(tel: string) {
  if (tel.length === 11)
    return tel.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  return tel.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
}

export default function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = React.use(params);

  const [data, setData] = React.useState<PageData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [filterStatus, setFilterStatus] = React.useState<Status | "TODOS">("TODOS");
  const [search, setSearch] = React.useState("");
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    try {
      const result = await apiFetchJson<PageData>(
        `/campaign/admin/${id}/registrations`
      );
      setData(result);
    } catch {
      // handled by null state
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (regId: string, status: Status) => {
    setUpdatingId(regId);
    try {
      await apiFetch(`/campaign/admin/registration/${regId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch {
      toast.error("Erro ao atualizar status");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExport = () => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
    window.open(`${base}/campaign/admin/${id}/export`, "_blank");
  };

  const filtered = React.useMemo(() => {
    if (!data) return [];
    return data.registrations.filter((r) => {
      const matchStatus =
        filterStatus === "TODOS" || r.status === filterStatus;
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        r.nome.toLowerCase().includes(q) ||
        r.cpf.includes(q) ||
        r.telefone.includes(q) ||
        (r.email ?? "").toLowerCase().includes(q) ||
        (r.orgao ?? "").toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [data, filterStatus, search]);

  const counts = React.useMemo(() => {
    if (!data) return {} as Record<Status | "TODOS", number>;
    const c = { TODOS: data.registrations.length } as Record<Status | "TODOS", number>;
    for (const s of ["PENDENTE", "CONTATADO", "CONVERTIDO", "REJEITADO"] as Status[]) {
      c[s] = data.registrations.filter((r) => r.status === s).length;
    }
    return c;
  }, [data]);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title={data?.campaign.name ?? "Campanha"}
        description={
          data ? `assecce.com.br/campanha/${data.campaign.slug}` : "Carregando detalhes..."
        }
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Campanhas", href: "/campanhas" },
          { label: data?.campaign.name ?? "Detalhes" },
        ]}
        actions={
          <>
            <Link href="/campanhas" className={PORTAL_SECONDARY_BTN}>
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar</span>
            </Link>
            <button
              type="button"
              onClick={handleExport}
              className={PORTAL_PRIMARY_BTN}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </button>
          </>
        }
      />

      {/* Stats Filter Cards */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(["TODOS", "PENDENTE", "CONTATADO", "CONVERTIDO", "REJEITADO"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setFilterStatus(s)}
              className={`rounded-xl p-4 text-left border transition-colors ${
                filterStatus === s
                  ? "border-[#1D4ED8] bg-[#EFF4FF]"
                  : "border-[#E6E8F0] bg-white hover:bg-[#FAFBFD]"
              }`}
            >
              <div
                className={`text-2xl font-semibold tabular-nums ${
                  filterStatus === s ? "text-[#1D4ED8]" : "text-[#111827]"
                }`}
              >
                {counts[s] ?? 0}
              </div>
              <div className="text-xs text-[#6B7280] mt-1">
                {s === "TODOS" ? "Total" : STATUS_LABELS[s]}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Search & Table */}
      <PortalCard
        title="Pré-cadastros recebidos"
        description={
          data
            ? `${filtered.length} registro${filtered.length !== 1 ? "s" : ""}${
                filterStatus !== "TODOS" ? ` · filtrado por ${STATUS_LABELS[filterStatus]}` : ""
              }`
            : undefined
        }
      >
        <div className="pb-5 mb-5 border-b border-[#F0F1F6]">
          <div className="relative flex items-center max-w-md">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              placeholder="Buscar por nome, CPF, telefone ou órgão..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>
        </div>

        {loading ? (
          <PortalTableSkeleton rows={6} cols={5} />
        ) : filtered.length === 0 ? (
          <div className="text-center py-12 text-[#6B7280] text-sm">
            Nenhum pré-cadastro encontrado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  {["Nome", "CPF", "Telefone", "E-mail", "Órgão", "Matrícula", "Cadastrado em", "Status"].map((h) => (
                    <th key={h} className="pb-3 px-3 first:pl-0 last:pr-0 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F8F9FC] transition-colors">
                    <td className="py-3.5 pr-3 font-medium text-sm text-[#111827] whitespace-nowrap">
                      {r.nome}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-[#4B5563] whitespace-nowrap">
                      {formatCPF(r.cpf)}
                    </td>
                    <td className="py-3.5 px-3 text-[#4B5563] whitespace-nowrap">
                      {formatPhone(r.telefone)}
                    </td>
                    <td className="py-3.5 px-3 text-[#6B7280]">
                      {r.email || <span className="text-[#D8DCE6]">—</span>}
                    </td>
                    <td className="py-3.5 px-3 text-[#4B5563]">
                      {r.orgao || <span className="text-[#D8DCE6]">—</span>}
                    </td>
                    <td className="py-3.5 px-3 text-[#4B5563] font-mono">
                      {r.matricula || <span className="text-[#D8DCE6]">—</span>}
                    </td>
                    <td className="py-3.5 px-3 text-[#6B7280] whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleString("pt-BR")}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      <select
                        value={r.status}
                        disabled={updatingId === r.id}
                        onChange={(e) =>
                          handleStatusChange(r.id, e.target.value as Status)
                        }
                        className={`text-xs font-medium px-2.5 py-1 rounded-full border-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 ${STATUS_COLORS[r.status]} disabled:opacity-60`}
                      >
                        {(Object.keys(STATUS_LABELS) as Status[]).map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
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
