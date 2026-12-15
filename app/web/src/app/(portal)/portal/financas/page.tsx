"use client";

import * as React from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { apiFetch } from "@/lib/api";
import { FinancialStats, MonthlyStats, FinancialRecord } from "@/lib/types";
import { usePortalUser } from "../../PortalUserContext";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Plus,
  Trash2,
  FileSpreadsheet,
  AlertCircle,
  Download,
  Printer,
  Loader2,
  X,
} from "lucide-react";
import {
  PortalPageHeader,
  PortalCard,
  MetricSparkCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

export default function FinancasPage() {
  const { user } = usePortalUser();
  const { confirm, ConfirmDialogModal } = useConfirmDialog();
  const [records, setRecords] = React.useState<FinancialRecord[]>([]);
  const [stats, setStats] = React.useState<FinancialStats | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [mounted, setMounted] = React.useState(false);

  // Filters
  const [typeFilter, setTypeFilter] = React.useState<string>("Todos");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("Todos");

  // Create Record Form Modal State
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [description, setDescription] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [type, setType] = React.useState("INCOME");
  const [category, setCategory] = React.useState("Mensalidades");
  const [date, setDate] = React.useState(new Date().toISOString().split("T")[0]);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const categories = ["Mensalidades", "Lazer", "Jurídico", "Administrativo", "Eventos"];

  React.useEffect(() => {
    setMounted(true);
    if (user?.id) {
      void loadData();
    }
  }, [user?.id]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [resList, resStats] = await Promise.all([
        apiFetch("/financials"),
        apiFetch("/financials/stats"),
      ]);
      if (resList.ok) {
        const data = await resList.json();
        setRecords(data);
      }
      if (resStats.ok) {
        const data = await resStats.json();
        setStats(data);
      }
    } catch (err) {
      console.error("Error loading financials:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!description || !amount || !date) {
      setSubmitError("Preencha todos os campos obrigatórios.");
      return;
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount === 0) {
      setSubmitError("Informe um valor numérico válido.");
      return;
    }

    const finalAmount = type === "EXPENSE" ? -Math.abs(numAmount) : Math.abs(numAmount);

    try {
      const res = await apiFetch("/financials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          amount: finalAmount,
          type,
          category,
          date: new Date(date).toISOString(),
        }),
      });

      if (res.ok) {
        setShowAddModal(false);
        setDescription("");
        setAmount("");
        setType("INCOME");
        setCategory("Mensalidades");
        setDate(new Date().toISOString().split("T")[0]);
        loadData();
      } else {
        const errData = await res.json();
        setSubmitError(errData.message || "Erro ao criar lançamento financeiro.");
      }
    } catch (err) {
      console.error(err);
      setSubmitError("Falha na rede.");
    }
  };

  const handleDeleteRecord = async (id: string) => {
    const ok = await confirm({
      title: "Excluir Lançamento Financeiro?",
      description:
        "Deseja realmente excluir permanentemente este lançamento financeiro?",
      confirmLabel: "Excluir Lançamento",
    });
    if (!ok) return;

    try {
      const res = await apiFetch(`/financials/${id}`, { method: "DELETE" });
      if (res.ok) {
        loadData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleExportCSV = () => {
    if (records.length === 0) return;
    
    // CSV Header (UTF-8 BOM is added for correct characters display in Excel)
    const headers = ["Descrição", "Categoria", "Data", "Tipo", "Valor (R$)"];
    const rows = records.map((rec) => [
      `"${rec.description.replace(/"/g, '""')}"`,
      `"${rec.category}"`,
      new Date(rec.date).toLocaleDateString("pt-BR"),
      rec.type === "INCOME" ? "Receita" : "Despesa",
      rec.amount.toFixed(2),
    ]);

    const csvContent = 
      "data:text/csv;charset=utf-8,\uFEFF" + 
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `balanco-financeiro-assec-${new Date().getFullYear()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintPDF = () => {
    window.print();
  };

  if (!mounted || !user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center bg-transparent">
        <div className="flex flex-col items-center gap-3 text-text-secondary animate-pulse">
          <Loader2 className="h-10 w-10 animate-spin text-accent-dark" />
          <span className="text-xs font-semibold">Carregando dados financeiros...</span>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const isPresident = user.role === "PRESIDENT";
  const isContabilidade = user.role === "CONTABILIDADE";
  const canManage = isAdmin || isContabilidade;

  if (!isAdmin && !isPresident && !isContabilidade) {
    return (
      <div className="p-8 text-center text-rose-600 font-semibold">
        Acesso negado. Esta área é restrita à diretoria e administração.
      </div>
    );
  }

  const filteredRecords = records.filter((rec) => {
    const matchesType = typeFilter === "Todos" || rec.type === typeFilter;
    const matchesCategory = categoryFilter === "Todos" || rec.category === categoryFilter;
    return matchesType && matchesCategory;
  });

  const orderedMonthly = (stats?.monthly ?? []).slice().reverse();
  const incomeSeries = orderedMonthly.map((m) => m.income);
  const expenseSeries = orderedMonthly.map((m) => m.expense);
  const balanceSeries = orderedMonthly.map((m) => m.income - m.expense);

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Fluxo financeiro"
        description={
          isPresident
            ? "Relatório de receitas, despesas e demonstrativos patrimoniais (somente leitura)."
            : "Controle financeiro da associação. Cadastre lançamentos, audite despesas e acompanhe o balanço."
        }
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Fluxo financeiro" },
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCSV}
              className={PORTAL_SECONDARY_BTN}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPDF}
              className={PORTAL_SECONDARY_BTN}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir PDF</span>
            </button>

            {canManage && (
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className={PORTAL_PRIMARY_BTN}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Novo lançamento</span>
              </button>
            )}
          </>
        }
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MetricSparkCard
          label="Receitas acumuladas"
          value={
            loading
              ? "..."
              : new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(stats?.totalIncome ?? 0)
          }
          subtitle="Entradas registradas"
          icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
          sparkline={incomeSeries}
          sparkColor="#10B981"
          loading={loading}
        />

        <MetricSparkCard
          label="Despesas acumuladas"
          value={
            loading
              ? "..."
              : new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(stats?.totalExpense ?? 0)
          }
          subtitle="Custos operacionais e serviços"
          icon={<TrendingDown className="h-4 w-4 text-rose-600" />}
          sparkline={expenseSeries}
          sparkColor="#F43F5E"
          loading={loading}
        />

        <MetricSparkCard
          label="Balanço do caixa"
          value={
            loading
              ? "..."
              : new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(stats?.balance ?? 0)
          }
          subtitle="Saldo consolidado disponível"
          icon={<DollarSign className="h-4 w-4 text-[#1D4ED8]" />}
          sparkline={balanceSeries}
          sparkColor={
            (stats?.balance ?? 0) >= 0 ? "#1D4ED8" : "#F43F5E"
          }
          loading={loading}
        />
      </div>

      {/* Cash Flow Visualizer (Chart Representation) */}
      {stats?.monthly && stats.monthly.length > 0 && (
        <PortalCard
          title="Demonstrativo do fluxo de caixa mensal (2026)"
          description="Comparativo visual entre entradas e saídas por mês"
          icon={<FileSpreadsheet className="h-4 w-4 text-[#1D4ED8]" />}
        >
          <div className="flex flex-col gap-5">
            <div className="flex items-end justify-between gap-4 h-60 border-b border-[#E6E8F0] pb-2 px-4">
              {stats.monthly.map((m: MonthlyStats, idx: number) => {
                const maxVal = Math.max(
                  ...stats.monthly.map((i: MonthlyStats) =>
                    Math.max(i.income, i.expense)
                  ),
                  1
                );
                const incHeight = (m.income / maxVal) * 100;
                const expHeight = (m.expense / maxVal) * 100;

                return (
                  <div
                    key={idx}
                    className="flex-1 flex flex-col items-center gap-2 max-w-[80px] h-full justify-end"
                  >
                    <div className="flex items-end gap-1.5 h-full w-full justify-center">
                      <div
                        className="bg-emerald-500 rounded-t w-5 transition-all duration-300 hover:opacity-85 relative group"
                        style={{ height: `${incHeight}%` }}
                      >
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-[#071A2D] text-white text-[10px] font-medium py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20">
                          {new Intl.NumberFormat("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          }).format(m.income)}
                        </div>
                      </div>
                      <div
                        className="bg-rose-500 rounded-t w-5 transition-all duration-300 hover:opacity-85 relative group"
                        style={{ height: `${expHeight}%` }}
                      >
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 bg-[#071A2D] text-white text-[10px] font-medium py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-20">
                          {new Intl.NumberFormat("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                          }).format(m.expense)}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-[#6B7280] truncate mt-1">
                      {m.month}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-5 text-xs font-medium text-[#4B5563] justify-center">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 bg-emerald-500 rounded-full" />
                <span>Receitas (Arrecadações / Parcerias)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 bg-rose-500 rounded-full" />
                <span>Despesas (Custos de Operação / Serviços)</span>
              </div>
            </div>
          </div>
        </PortalCard>
      )}

      {/* Filters and List */}
      <PortalCard
        title="Histórico de lançamentos"
        description={`${filteredRecords.length} registro(s) exibido(s)`}
        action={
          <div className="flex flex-wrap gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-8 px-2.5 border border-[#D8DCE6] rounded-lg text-xs font-medium bg-white text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="Todos">Todos os lançamentos</option>
              <option value="INCOME">Receitas (+)</option>
              <option value="EXPENSE">Despesas (-)</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 px-2.5 border border-[#D8DCE6] rounded-lg text-xs font-medium bg-white text-[#111827] focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="Todos">Todas as categorias</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {loading ? (
          <PortalTableSkeleton rows={6} cols={4} />
        ) : filteredRecords.length === 0 ? (
          <div className="text-center py-10 text-[#6B7280] text-sm">
            Nenhum lançamento financeiro corresponde aos filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  <th className="pb-3 pr-4">Descrição</th>
                  <th className="pb-3 px-4">Categoria</th>
                  <th className="pb-3 px-4">Data</th>
                  <th className="pb-3 px-4 text-right">Valor</th>
                  {canManage && <th className="pb-3 pl-4 text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-[#F8F9FC] transition-colors"
                  >
                    <td className="py-3.5 pr-4 font-medium text-sm text-[#111827]">
                      {rec.description}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge label={rec.category} variant="neutral" dot={false} />
                    </td>
                    <td className="py-3.5 px-4 text-[#6B7280] whitespace-nowrap">
                      {new Date(rec.date).toLocaleDateString("pt-BR")}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${
                        rec.type === "INCOME" ? "text-emerald-700" : "text-rose-600"
                      }`}
                    >
                      {rec.type === "INCOME" ? "+" : ""}
                      {new Intl.NumberFormat("pt-BR", {
                        style: "currency",
                        currency: "BRL",
                      }).format(rec.amount)}
                    </td>
                    {canManage && (
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#6B7280] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Excluir lançamento"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PortalCard>

      {/* Add Record Modal */}
      {showAddModal && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-[#E6E8F0]">
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex justify-between items-center">
              <h3 className="font-semibold text-base text-[#111827]">
                Novo lançamento financeiro
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddRecord} className="p-5 space-y-4">
              {submitError && (
                <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-xl border border-rose-200 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label className={PORTAL_LABEL_CLS}>Descrição</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Arrecadação de Mensalidades"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={PORTAL_INPUT_CLS}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={PORTAL_LABEL_CLS}>Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className={PORTAL_SELECT_CLS}
                  >
                    <option value="INCOME">Receita (+)</option>
                    <option value="EXPENSE">Despesa (-)</option>
                  </select>
                </div>
                <div>
                  <label className={PORTAL_LABEL_CLS}>Categoria</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={PORTAL_SELECT_CLS}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={PORTAL_LABEL_CLS}>Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={PORTAL_INPUT_CLS}
                  />
                </div>
                <div>
                  <label className={PORTAL_LABEL_CLS}>Data</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className={PORTAL_INPUT_CLS}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-[#F0F1F6] pt-4 mt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className={PORTAL_SECONDARY_BTN}
                >
                  Cancelar
                </button>
                <button type="submit" className={PORTAL_PRIMARY_BTN}>
                  Salvar lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {ConfirmDialogModal}
    </div>
  );
}
