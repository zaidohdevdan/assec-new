"use client";

import * as React from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  Mail,
  Calendar,
  UserCheck,
  X,
  Search,
  CheckCircle,
  Clock,
  Trash2,
  Download,
  MessageCircle,
  Loader2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { usePortalUser } from "../../PortalUserContext";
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
} from "@/components/portal/ui";

interface MessageItem {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
}

function isMembershipProposal(subject: string): boolean {
  const s = subject.toLowerCase();
  return (
    s.includes("pré-associação") ||
    s.includes("pre-associacao") ||
    s.includes("filiação") ||
    s.includes("filiacao")
  );
}

function extractPhoneDigits(message: string): string | null {
  const match = message.match(
    /(?:CELULAR\/TELEFONE|Telefone|Celular|WhatsApp)\s*:\s*([0-9()\s.-]{8,20})/i
  );
  if (!match?.[1]) return null;
  const digits = match[1].replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) return null;
  return digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
}

export default function PropostasPage() {
  const { user } = usePortalUser();
  const [messages, setMessages] = React.useState<MessageItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedMessage, setSelectedMessage] =
    React.useState<MessageItem | null>(null);
  const [messageToDelete, setMessageToDelete] =
    React.useState<MessageItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<
    "ALL" | "PROPOSAL" | "CONTACT"
  >("ALL");
  const [statusFilter, setStatusFilter] = React.useState<
    "ALL" | "UNREAD" | "READ"
  >("ALL");

  const loadMessages = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch("/contact");
      if (res.ok) {
        const data: MessageItem[] = await res.json();
        setMessages(
          data.sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
        );
      }
    } catch (err) {
      console.error("Error fetching contact messages:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (user?.id) {
      void loadMessages();
    }
  }, [user?.id, loadMessages]);

  // Keyboard accessibility for modal closing
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedMessage(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleToggleRead = async (msg: MessageItem, nextRead: boolean) => {
    try {
      const res = await apiFetch(`/contact/${msg.id}/read`, {
        method: "PATCH",
        body: JSON.stringify({ read: nextRead }),
      });
      if (res.ok) {
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, read: nextRead } : m))
        );
        setSelectedMessage((prev) =>
          prev && prev.id === msg.id ? { ...prev, read: nextRead } : prev
        );
      }
    } catch (err) {
      console.error("Error updating message status:", err);
    }
  };

  const handleOpenMessage = (msg: MessageItem) => {
    setSelectedMessage(msg);
    if (!msg.read) {
      void handleToggleRead(msg, true);
    }
  };

  const confirmDeleteMessage = async () => {
    if (!messageToDelete) return;
    setDeleting(true);
    try {
      const res = await apiFetch(`/contact/${messageToDelete.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const deletedId = messageToDelete.id;
        setMessages((prev) => prev.filter((m) => m.id !== deletedId));
        if (selectedMessage?.id === deletedId) {
          setSelectedMessage(null);
        }
        setMessageToDelete(null);
      }
    } catch (err) {
      console.error("Error deleting message:", err);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredMessages.length === 0) return;

    const headers = [
      "Nome",
      "E-mail",
      "Assunto",
      "Tipo",
      "Status",
      "Data",
      "Mensagem",
    ];
    const rows = filteredMessages.map((m) => [
      `"${m.name.replace(/"/g, '""')}"`,
      `"${m.email.replace(/"/g, '""')}"`,
      `"${m.subject.replace(/"/g, '""')}"`,
      isMembershipProposal(m.subject) ? "Proposta de Filiação" : "Contato Geral",
      m.read ? "Atendida/Lida" : "Pendente",
      new Date(m.createdAt).toLocaleString("pt-BR"),
      `"${m.message.replace(/"/g, '""').replace(/\r?\n/g, " | ")}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8,\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `propostas-e-contatos-assec-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!user) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center bg-transparent">
        <div className="flex flex-col items-center gap-3 text-text-secondary animate-pulse">
          <Loader2 className="h-10 w-10 animate-spin text-accent-dark" />
          <span className="text-xs font-semibold">
            Carregando propostas e contatos...
          </span>
        </div>
      </div>
    );
  }

  const isAdmin = user.role === "ADMIN";
  const isPresident = user.role === "PRESIDENT";

  if (!isAdmin && !isPresident) {
    return (
      <div className="p-8 text-center text-rose-600 font-semibold">
        Acesso negado. Esta página é exclusiva para a administração e diretoria.
      </div>
    );
  }

  const totalCount = messages.length;
  const unreadCount = messages.filter((m) => !m.read).length;
  const proposalsCount = messages.filter((m) =>
    isMembershipProposal(m.subject)
  ).length;
  const contactsCount = totalCount - proposalsCount;

  const filteredMessages = messages.filter((msg) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      msg.name.toLowerCase().includes(q) ||
      msg.email.toLowerCase().includes(q) ||
      msg.subject.toLowerCase().includes(q) ||
      msg.message.toLowerCase().includes(q);

    const isProposal = isMembershipProposal(msg.subject);
    const matchesCategory =
      categoryFilter === "ALL" ||
      (categoryFilter === "PROPOSAL" && isProposal) ||
      (categoryFilter === "CONTACT" && !isProposal);

    const matchesStatus =
      statusFilter === "ALL" ||
      (statusFilter === "UNREAD" && !msg.read) ||
      (statusFilter === "READ" && msg.read);

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const selectedPhone = selectedMessage
    ? extractPhoneDigits(selectedMessage.message)
    : null;

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Propostas e contatos"
        description="Gerencie solicitações de pré-associação, fichas de filiação online e mensagens enviadas pelo site."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Propostas & contatos" },
        ]}
        actions={
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={filteredMessages.length === 0}
            className={PORTAL_SECONDARY_BTN}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV ({filteredMessages.length})</span>
          </button>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricSparkCard
          label="Total recebido"
          value={loading ? "..." : totalCount}
          subtitle="Registros no período"
          icon={<Mail className="h-4 w-4 text-[#1D4ED8]" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Pendentes (não lidas)"
          value={loading ? "..." : unreadCount}
          subtitle="Aguardando atendimento"
          badge={unreadCount > 0 ? "Ação necessária" : undefined}
          badgeVariant="warning"
          icon={<Clock className="h-4 w-4 text-amber-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Propostas de filiação"
          value={loading ? "..." : proposalsCount}
          subtitle="Pré-associações e leads"
          icon={<UserCheck className="h-4 w-4 text-emerald-600" />}
          loading={loading}
        />
        <MetricSparkCard
          label="Contatos / dúvidas"
          value={loading ? "..." : contactsCount}
          subtitle="Mensagens institucionais"
          icon={<CheckCircle className="h-4 w-4 text-blue-600" />}
          loading={loading}
        />
      </div>

      {/* Filters & Table */}
      <PortalCard
        title="Caixa de propostas e mensagens"
        description={`${filteredMessages.length} registro(s) encontrado(s)`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pb-5 mb-5 border-b border-[#F0F1F6]">
          <div className="relative flex items-center">
            <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, e-mail, órgão, telefone..."
              className={`${PORTAL_INPUT_CLS} pl-9`}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(
                e.target.value as "ALL" | "PROPOSAL" | "CONTACT"
              )
            }
            className={PORTAL_SELECT_CLS}
          >
            <option value="ALL">Todos os tipos</option>
            <option value="PROPOSAL">
              Apenas propostas de filiação / pré-associação
            </option>
            <option value="CONTACT">Apenas contatos gerais / dúvidas</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | "UNREAD" | "READ")
            }
            className={PORTAL_SELECT_CLS}
          >
            <option value="ALL">Todos os status</option>
            <option value="UNREAD">Pendentes (não lidas)</option>
            <option value="READ">Atendidas (lidas)</option>
          </select>
        </div>

        {loading ? (
          <PortalTableSkeleton rows={6} cols={5} />
        ) : filteredMessages.length === 0 ? (
          <div className="text-center py-12 text-sm text-[#6B7280]">
            Nenhuma proposta ou contato corresponde aos filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3 px-3">Nome</th>
                  <th className="pb-3 px-3">E-mail</th>
                  <th className="pb-3 px-3">Assunto / origem</th>
                  <th className="pb-3 px-3">Data</th>
                  <th className="pb-3 px-3">Resumo</th>
                  <th className="pb-3 pl-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {filteredMessages.map((msg) => {
                  const phone = extractPhoneDigits(msg.message);
                  const isProposal = isMembershipProposal(msg.subject);

                  return (
                    <tr
                      key={msg.id}
                      className={`transition-colors ${
                        msg.read
                          ? "bg-white hover:bg-[#F8F9FC]"
                          : "bg-amber-50/35 hover:bg-amber-50/60"
                      }`}
                    >
                      <td className="py-3.5 pr-4 whitespace-nowrap">
                        <StatusBadge
                          label={msg.read ? "Atendida" : "Nova"}
                          variant={msg.read ? "success" : "warning"}
                        />
                      </td>
                      <td className="py-3.5 px-3 font-medium text-sm text-[#111827]">
                        {msg.name}
                      </td>
                      <td className="py-3.5 px-3 text-[#6B7280] text-xs">
                        {msg.email}
                      </td>
                      <td className="py-3.5 px-3">
                        <StatusBadge
                          label={msg.subject}
                          variant={isProposal ? "info" : "neutral"}
                          dot={false}
                        />
                      </td>
                      <td className="py-3.5 px-3 text-[#6B7280] text-xs whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#9CA3AF]" />
                          <span>
                            {new Date(msg.createdAt).toLocaleDateString("pt-BR")}
                          </span>
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div
                          className="text-xs text-[#4B5563] max-w-xs truncate"
                          title={msg.message}
                        >
                          {msg.message}
                        </div>
                      </td>
                      <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {phone && (
                            <a
                              href={`https://wa.me/${phone}?text=${encodeURIComponent(
                                `Olá, ${msg.name}! Recebemos sua solicitação (${msg.subject}) no portal da ASSEC.`
                              )}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                              title="Chamar no WhatsApp"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span className="hidden xl:inline">WhatsApp</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenMessage(msg)}
                            className="inline-flex items-center h-8 px-2.5 rounded-lg bg-white hover:bg-[#F5F6FA] text-[#111827] border border-[#D8DCE6] text-xs font-medium transition-colors"
                          >
                            Visualizar
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setMessageToDelete(msg)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-transparent text-[#6B7280] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Excluir registro"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
        )}
      </PortalCard>

      {/* Contact / Proposal Details Modal */}
      {selectedMessage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => setSelectedMessage(null)}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto relative border border-[#E6E8F0] animate-in fade-in zoom-in-95 duration-150 text-left"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex justify-between items-start gap-3">
              <div>
                <StatusBadge
                  label={selectedMessage.subject}
                  variant={
                    isMembershipProposal(selectedMessage.subject)
                      ? "info"
                      : "neutral"
                  }
                  dot={false}
                />
                <h2
                  id="modal-title"
                  className="font-semibold text-lg text-[#111827] mt-2"
                >
                  {selectedMessage.name}
                </h2>
                <a
                  href={`mailto:${selectedMessage.email}`}
                  className="text-xs text-[#1D4ED8] hover:underline block mt-0.5"
                >
                  {selectedMessage.email}
                </a>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMessage(null)}
                className="text-[#6B7280] hover:text-[#111827] hover:bg-[#F5F6FA] transition-colors p-1.5 rounded-lg"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <div className="text-xs font-medium text-[#4B5563]">
                Detalhes da mensagem / proposta
              </div>
              <div className="bg-[#FAFBFD] p-4 rounded-xl text-[#111827] whitespace-pre-wrap leading-relaxed border border-[#E6E8F0] font-mono text-xs">
                {selectedMessage.message}
              </div>
              <div className="text-xs text-[#6B7280] flex justify-between items-center pt-1">
                <span>
                  Recebido em:{" "}
                  {new Date(selectedMessage.createdAt).toLocaleString("pt-BR")}
                </span>
                <StatusBadge
                  label={selectedMessage.read ? "Atendida / lida" : "Pendente"}
                  variant={selectedMessage.read ? "success" : "warning"}
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAFBFD] border-t border-[#F0F1F6] flex flex-wrap justify-between items-center gap-2.5">
              <div className="flex flex-wrap gap-2">
                {selectedPhone && (
                  <a
                    href={`https://wa.me/${selectedPhone}?text=${encodeURIComponent(
                      `Olá, ${selectedMessage.name}! Recebemos sua solicitação (${selectedMessage.subject}) no portal da ASSEC.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
                <a
                  href={`mailto:${selectedMessage.email}?subject=${encodeURIComponent(
                    `ASSEC - Retorno: ${selectedMessage.subject}`
                  )}`}
                  className={PORTAL_PRIMARY_BTN}
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Responder e-mail</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setMessageToDelete(selectedMessage)}
                    className={PORTAL_DANGER_BTN}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Excluir</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    handleToggleRead(selectedMessage, !selectedMessage.read)
                  }
                  className={PORTAL_SECONDARY_BTN}
                >
                  {selectedMessage.read
                    ? "Marcar pendente"
                    : "Marcar atendida"}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMessage(null)}
                  className={PORTAL_SECONDARY_BTN}
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Deletion Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(messageToDelete)}
        title="Excluir Proposta / Mensagem?"
        subtitle="Esta ação não pode ser desfeita."
        description={
          messageToDelete ? (
            <>
              Deseja realmente{" "}
              <strong className="text-red-600">EXCLUIR permanentemente</strong>{" "}
              o registro enviado por <strong>{messageToDelete.name}</strong> (
              <em>{messageToDelete.subject}</em>)?
            </>
          ) : null
        }
        confirmLabel="Excluir Permanentemente"
        loading={deleting}
        onConfirm={confirmDeleteMessage}
        onCancel={() => {
          if (!deleting) setMessageToDelete(null);
        }}
      />
    </div>
  );
}

