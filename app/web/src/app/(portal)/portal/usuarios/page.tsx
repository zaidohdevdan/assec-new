"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { User, PlusCircle, Search, Edit3, Trash2, X, AlertCircle, CheckCircle2, Camera, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { User as UserType } from "@/lib/types";
import { compressImage, uploadImageDataUrl } from "@/lib/image";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_SOLID_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_SELECT_CLS,
  PORTAL_LABEL_CLS,
  type StatusBadgeVariant,
} from "@/components/portal/ui";

// Form validation schema
const userFormSchema = z
  .object({
    name: z.string().min(3, "O nome deve ter pelo menos 3 caracteres"),
    email: z.string().email("E-mail inválido"),
    password: z.string().optional().or(z.literal("")),
    confirmPassword: z.string().optional().or(z.literal("")),
    role: z.enum(["USER", "PROFESSIONAL", "ADMIN", "PRESIDENT", "CONTABILIDADE", "EDITOR"]),
    status: z.string().min(1, "Selecione o status"),
    cpf: z.string().optional().or(z.literal("")),
    rg: z.string().optional().or(z.literal("")),
    matricula: z.string().optional().or(z.literal("")),
    org: z.string().optional().or(z.literal("")),
    specialty: z.string().optional().or(z.literal("")),
  })
  .refine(
    (data) => {
      if (data.password && data.password.trim().length > 0) {
        return data.password.length >= 10 && data.password.length <= 128;
      }
      return true;
    },
    {
      message: "A senha deve ter entre 10 e 128 caracteres",
      path: ["password"],
    }
  )
  .refine(
    (data) => {
      if (data.password && data.password.trim().length > 0) {
        return data.password === data.confirmPassword;
      }
      return true;
    },
    {
      message: "As senhas não coincidem",
      path: ["confirmPassword"],
    }
  );

type UserFormData = z.infer<typeof userFormSchema>;

export default function UsuariosManagerPage() {
  const [users, setUsers] = React.useState<UserType[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = React.useState("");
  const [roleFilter, setRoleFilter] = React.useState("Todos");
  const [statusFilter, setStatusFilter] = React.useState("Todos");

  // Modal states
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingUser, setEditingUser] = React.useState<UserType | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);
  const [userToDelete, setUserToDelete] = React.useState<UserType | null>(null);

  // Card Photo States for Admin Edit
  const [cardPhotoBase64, setCardPhotoBase64] = React.useState<string | null>(null);
  const [cardPhotoError, setCardPhotoError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleCardPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setCardPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const base64String = await compressImage(file, {
        maxWidth: 400,
        maxHeight: 400,
        quality: 0.75,
        format: "image/webp",
      });
      const uploadedUrl = await uploadImageDataUrl(base64String, "photos");
      setCardPhotoBase64(uploadedUrl);
    } catch (err) {
      console.error(err);
      setCardPhotoError((err as Error).message || "Erro ao processar imagem.");
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      role: "USER",
      status: "Ativo",
      cpf: "",
      rg: "",
      matricula: "",
      org: "",
      specialty: "",
    },
  });

  const selectedRole = watch("role");

  const fetchUsers = async () => {
    try {
      const res = await apiFetch("/users");
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
      } else {
        setErrorMsg("Erro ao buscar usuários do servidor.");
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Falha na conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchUsers();
  }, []);

  const openCreateModal = () => {
    setEditingUser(null);
    setCardPhotoBase64(null);
    setCardPhotoError(null);
    reset({
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      role: "USER",
      status: "Ativo",
      cpf: "",
      rg: "",
      matricula: "",
      org: "",
      specialty: "",
    });
    setErrorMsg(null);
    setSuccessMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (user: UserType) => {
    setEditingUser(user);
    setCardPhotoBase64(user.photoUrl || null);
    setCardPhotoError(null);
    reset({
      name: user.name || "",
      email: user.email || "",
      password: "", // Leave blank for edit unless resetting
      confirmPassword: "",
      role: user.role || "USER",
      status: user.status || "Ativo",
      cpf: user.cpf || "",
      rg: user.rg || "",
      matricula: user.matricula || "",
      org: user.org || "",
      specialty: user.specialty || "",
    });
    setErrorMsg(null);
    setSuccessMsg(null);
    setModalOpen(true);
  };

  const onSubmit = async (data: UserFormData) => {
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    // Prepare payload
    const payload: Partial<UserType> & { password?: string } = {
      name: data.name,
      email: data.email,
      role: data.role,
      status: data.status,
      cpf: data.cpf || null,
      rg: data.rg || null,
      matricula: data.matricula || null,
      org: data.org || null,
      specialty: data.role === "PROFESSIONAL" ? data.specialty || null : null,
      photoUrl: cardPhotoBase64,
    };

    if (data.password && data.password.trim().length > 0) {
      payload.password = data.password;
    } else if (!editingUser) {
      // Require password for new users
      setErrorMsg("A senha é obrigatória para novos usuários.");
      setSubmitting(false);
      return;
    }

    try {
      const url = editingUser ? `/users/${editingUser.id}` : "/users";
      const method = editingUser ? "PUT" : "POST";

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setSuccessMsg(
          editingUser
            ? "Usuário atualizado com sucesso!"
            : "Novo usuário criado com sucesso!"
        );
        setModalOpen(false);
        fetchUsers();
      } else {
        const errData = await res.json();
        setErrorMsg(errData?.message ?? "Ocorreu um erro ao salvar o usuário.");
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Erro de conexão. Verifique se o servidor está rodando.");
    } finally {
      setSubmitting(false);
    }
  };

  const requestDeleteUser = (user: UserType) => {
    setUserToDelete(user);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/users/${userToDelete.id}`, { method: "DELETE" });
      if (res.ok) {
        setSuccessMsg(`Usuário "${userToDelete.name}" excluído com sucesso.`);
        fetchUsers();
      } else {
        const errData = await res.json().catch(() => null);
        setErrorMsg(errData?.message ?? "Erro ao excluir usuário.");
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Erro de conexão. Verifique se o servidor está rodando.");
    } finally {
      setSubmitting(false);
      setDeleteConfirmOpen(false);
      setUserToDelete(null);
    }
  };

  // Client-side filtering logic
  const filteredUsers = users.filter((u) => {
    const matchesSearch =
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesRole = roleFilter === "Todos" || u.role === roleFilter;
    const matchesStatus = statusFilter === "Todos" || u.status === statusFilter;

    return matchesSearch && matchesRole && matchesStatus;
  });

  const getRoleVariant = (role: string): StatusBadgeVariant => {
    switch (role) {
      case "ADMIN":
        return "gold";
      case "PRESIDENT":
      case "PROFESSIONAL":
        return "info";
      case "CONTABILIDADE":
        return "success";
      case "EDITOR":
        return "warning";
      default:
        return "neutral";
    }
  };

  const getStatusVariant = (status: string): StatusBadgeVariant => {
    if (status === "Ativo") return "success";
    if (status === "Suspenso") return "warning";
    return "danger";
  };

  return (
    <div className="space-y-6">
      <PortalPageHeader
        title="Gerenciamento de usuários"
        description="Painel administrativo com controle root sobre associados, profissionais e equipe gestora."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Gerenciar usuários" },
        ]}
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className={PORTAL_PRIMARY_BTN}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Cadastrar usuário</span>
          </button>
        }
      />

      {successMsg && (
        <div
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-700 flex items-center gap-2.5"
          role="alert"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Filters & Users Table */}
      <PortalCard
        title="Contas cadastradas"
        description={
          loading
            ? "Carregando listagem..."
            : `${filteredUsers.length} de ${users.length} usuário(s) exibido(s)`
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pb-5 mb-5 border-b border-[#F0F1F6]">
          <div className="col-span-1 md:col-span-2">
            <label htmlFor="search" className={PORTAL_LABEL_CLS}>
              Buscar por nome ou e-mail
            </label>
            <div className="relative flex items-center">
              <Search className="absolute left-3 h-4 w-4 text-[#9CA3AF] pointer-events-none" />
              <input
                id="search"
                type="text"
                placeholder="Ex: Marcos Oliveira..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`${PORTAL_INPUT_CLS} pl-9`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="role-filter" className={PORTAL_LABEL_CLS}>
              Filtrar por perfil (role)
            </label>
            <select
              id="role-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className={PORTAL_SELECT_CLS}
            >
              <option value="Todos">Todos</option>
              <option value="USER">Associado (USER)</option>
              <option value="PROFESSIONAL">Profissional (PROFESSIONAL)</option>
              <option value="ADMIN">Administrador (ADMIN)</option>
              <option value="PRESIDENT">Presidente (PRESIDENT)</option>
              <option value="CONTABILIDADE">Contabilidade (CONTABILIDADE)</option>
              <option value="EDITOR">Editor (EDITOR)</option>
            </select>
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
              <option value="Todos">Todos</option>
              <option value="Ativo">Ativo</option>
              <option value="Inativo">Inativo</option>
              <option value="Suspenso">Suspenso</option>
            </select>
          </div>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto">
          {loading ? (
            <PortalTableSkeleton rows={6} cols={6} />
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-14 text-sm text-[#6B7280]">
              Nenhum usuário corresponde aos filtros ou pesquisa informada.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6E8F0] text-[#6B7280] font-medium">
                  <th className="pb-3 pr-4">Nome & contato</th>
                  <th className="pb-3 px-4">Perfil</th>
                  <th className="pb-3 px-4">Status</th>
                  <th className="pb-3 px-4">Documentação</th>
                  <th className="pb-3 px-4">Órgão / Especialidade</th>
                  <th className="pb-3 pl-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1F6]">
                {filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className="text-[#111827] hover:bg-[#F8F9FC] transition-colors"
                  >
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-3">
                        {user.avatarUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="h-9 w-9 rounded-full object-cover border border-[#E6E8F0] shrink-0"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-[#F5F6FA] border border-[#E6E8F0] text-[#374151] flex items-center justify-center font-semibold text-xs shrink-0">
                            {user.name.substring(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="flex flex-col min-w-0">
                          <span className="font-medium text-sm text-[#111827] truncate">
                            {user.name}
                          </span>
                          <span className="text-xs text-[#6B7280] truncate">
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge
                        label={user.role}
                        variant={getRoleVariant(user.role)}
                        dot={false}
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge
                        label={user.status}
                        variant={getStatusVariant(user.status)}
                      />
                    </td>
                    <td className="py-3.5 px-4 space-y-0.5 font-mono text-[11px] text-[#4B5563]">
                      {user.cpf && <p>CPF: {user.cpf}</p>}
                      {user.rg && <p>RG: {user.rg}</p>}
                      {user.matricula && <p>Matr.: {user.matricula}</p>}
                      {!user.cpf && !user.rg && !user.matricula && (
                        <span className="text-[#9CA3AF]">-</span>
                      )}
                      {user.photoUrl ? (
                        <div className="flex items-center gap-1 font-sans text-[11px] text-emerald-700 font-medium pt-0.5">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Foto carteira OK</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 font-sans text-[11px] text-rose-600 font-medium pt-0.5">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>Sem foto carteira</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-[#4B5563]">
                      {user.role === "PROFESSIONAL" ? (
                        <StatusBadge
                          label={user.specialty || "Não definida"}
                          variant="info"
                          dot={false}
                        />
                      ) : user.org ? (
                        <span>{user.org}</span>
                      ) : (
                        <span className="text-[#9CA3AF]">-</span>
                      )}
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(user)}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white hover:bg-[#F5F6FA] text-[#111827] border border-[#D8DCE6] text-xs font-medium transition-colors"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#6B7280]" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteUser(user)}
                          disabled={user.email === "admin@assec.com.br"}
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-medium transition-colors disabled:opacity-30 disabled:pointer-events-none"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Excluir</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </PortalCard>

      {/* Creation / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto relative border border-[#E6E8F0] animate-in fade-in zoom-in-95 duration-150 text-left"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="px-5 py-4 border-b border-[#F0F1F6] flex items-center justify-between gap-3">
              <div className="flex gap-2.5 items-center text-[#111827]">
                <span className="h-8 w-8 rounded-lg bg-[#EFF4FF] text-[#1D4ED8] flex items-center justify-center">
                  <User className="h-4 w-4" />
                </span>
                <h2 id="modal-title" className="font-semibold text-base text-[#111827]">
                  {editingUser ? `Editar usuário: ${editingUser.name}` : "Cadastrar novo usuário"}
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
              {errorMsg && (
                <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                {/* Photo Edit Section (Official Card Photo) */}
                <div className="flex flex-col items-center gap-2 border-b border-[#F0F1F6] pb-4">
                  <span className="text-xs font-medium text-[#374151] block">
                    Foto oficial da carteirinha
                  </span>
                  <div className="relative group">
                    <div className="h-24 w-20 rounded-lg border border-[#D8DCE6] bg-[#FAFBFD] overflow-hidden flex items-center justify-center relative">
                      {cardPhotoBase64 ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={cardPhotoBase64}
                          alt="Foto da carteirinha"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-[#9CA3AF] w-full h-full p-2 text-center">
                          <span className="text-[10px] font-medium">Sem foto</span>
                          <span className="text-[9px] text-[#9CA3AF] mt-0.5">Oficial</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="absolute inset-0 bg-black/45 text-white rounded-lg flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 focus:outline-none"
                      aria-label="Alterar foto da carteirinha"
                    >
                      <Camera className="h-5 w-5" />
                      <span className="text-[10px] font-medium mt-1">Alterar</span>
                    </button>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleCardPhotoChange}
                    accept="image/*"
                    className="hidden"
                  />

                  <div className="flex gap-2 items-center">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-medium text-[#1D4ED8] hover:underline focus:outline-none"
                    >
                      Escolher foto
                    </button>
                    {cardPhotoBase64 && (
                      <>
                        <span className="text-xs text-[#D8DCE6]">|</span>
                        <button
                          type="button"
                          onClick={() => setCardPhotoBase64(null)}
                          className="text-xs font-medium text-rose-600 hover:underline focus:outline-none"
                        >
                          Remover
                        </button>
                      </>
                    )}
                  </div>
                  {cardPhotoError && (
                    <span className="text-xs text-rose-600 font-medium">{cardPhotoError}</span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Nome completo"
                    placeholder="Ex: SGT. MARCOS OLIVEIRA"
                    error={errors.name?.message}
                    {...register("name")}
                  />

                  <Input
                    label="Endereço de e-mail"
                    type="email"
                    placeholder="Ex: marcos@assec.com.br"
                    error={errors.email?.message}
                    {...register("email")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="role" className={PORTAL_LABEL_CLS}>
                      Perfil / Role do usuário
                    </label>
                    <select
                      id="role"
                      className={PORTAL_SELECT_CLS}
                      {...register("role")}
                    >
                      <option value="USER">Associado (USER)</option>
                      <option value="PROFESSIONAL">Profissional (PROFESSIONAL)</option>
                      <option value="ADMIN">Administrador (ADMIN)</option>
                      <option value="PRESIDENT">Presidente (PRESIDENT)</option>
                      <option value="CONTABILIDADE">Contabilidade (CONTABILIDADE)</option>
                      <option value="EDITOR">Editor (EDITOR)</option>
                    </select>
                    {errors.role?.message && (
                      <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.role.message}</span>
                    )}
                  </div>

                  <div>
                    <label htmlFor="status" className={PORTAL_LABEL_CLS}>
                      Status da conta
                    </label>
                    <select
                      id="status"
                      className={PORTAL_SELECT_CLS}
                      {...register("status")}
                    >
                      <option value="Ativo">Ativo</option>
                      <option value="Inativo">Inativo</option>
                      <option value="Suspenso">Suspenso</option>
                    </select>
                    {errors.status?.message && (
                      <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.status.message}</span>
                    )}
                  </div>
                </div>

                {selectedRole === "PROFESSIONAL" && (
                  <div>
                    <label htmlFor="specialty" className={PORTAL_LABEL_CLS}>
                      Especialidade médica / profissional
                    </label>
                    <select
                      id="specialty"
                      className={PORTAL_SELECT_CLS}
                      {...register("specialty")}
                    >
                      <option value="Fisioterapia">Fisioterapia</option>
                      <option value="Assistência Jurídica">Assistência Jurídica</option>
                      <option value="Enfermaria">Enfermaria</option>
                      <option value="Psicologia">Psicologia</option>
                      <option value="Administrativo">Administrativo</option>
                    </select>
                    {errors.specialty?.message && (
                      <span className="text-xs text-rose-600 font-medium mt-1 block">{errors.specialty.message}</span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="CPF"
                    placeholder="000.000.000-00"
                    error={errors.cpf?.message}
                    {...register("cpf")}
                  />

                  <Input
                    label="RG"
                    placeholder="RG / Órgão Emissor"
                    error={errors.rg?.message}
                    {...register("rg")}
                  />

                  <Input
                    label="Matrícula funcional"
                    placeholder="ASSEC-YYYY-XXXX"
                    error={errors.matricula?.message}
                    {...register("matricula")}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="org-select" className={PORTAL_LABEL_CLS}>
                      Cargo / corporação
                    </label>
                    <select
                      id="org-select"
                      className={PORTAL_SELECT_CLS}
                      {...register("org")}
                    >
                      <option value="">Selecione a corporação...</option>
                      <option value="POLICIAL PENAL">POLICIAL PENAL</option>
                      <option value="POLICIAL MILITAR">POLICIAL MILITAR</option>
                      <option value="POLICIAL CIVIL">POLICIAL CIVIL</option>
                      <option value="BOMBEIRO MILITAR">BOMBEIRO MILITAR</option>
                      <option value="PERITO CRIMINAL">PERITO CRIMINAL</option>
                    </select>
                    {errors.org?.message && (
                      <span className="text-xs text-rose-600">{errors.org.message}</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label={editingUser ? "Nova senha (opcional)" : "Senha de acesso (mín. 10 caracteres)"}
                    type="password"
                    placeholder={editingUser ? "••••••••••" : "Mínimo de 10 caracteres"}
                    error={errors.password?.message}
                    {...register("password")}
                  />

                  <Input
                    label={editingUser ? "Confirmar nova senha" : "Confirmar senha"}
                    type="password"
                    placeholder={editingUser ? "••••••••" : "Repita a senha"}
                    error={errors.confirmPassword?.message}
                    {...register("confirmPassword")}
                  />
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
                    disabled={submitting}
                    className={PORTAL_PRIMARY_BTN}
                  >
                    {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{editingUser ? "Atualizar usuário" : "Cadastrar usuário"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Custom Deletion Confirmation Modal */}
      {deleteConfirmOpen && userToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A2D]/45 backdrop-blur-[2px]"
          onClick={() => {
            if (!submitting) setDeleteConfirmOpen(false);
          }}
        >
          <div
            className="bg-white rounded-xl shadow-xl max-w-md w-full relative border border-[#E6E8F0] animate-in fade-in zoom-in-95 duration-150 text-left overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
          >
            <div className="p-5 sm:p-6">
              <div className="flex gap-3 items-start mb-4">
                <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="delete-modal-title" className="font-semibold text-base text-[#111827]">
                    Excluir usuário?
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Esta ação não pode ser desfeita.
                  </p>
                </div>
              </div>

              <div className="text-xs sm:text-sm text-[#374151] leading-relaxed">
                Deseja realmente <strong className="text-rose-600">excluir permanentemente</strong> o usuário{" "}
                <strong>{userToDelete.name}</strong>? Todos os agendamentos e registros vinculados a ele serão removidos.
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#FAFBFD] border-t border-[#F0F1F6] flex justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteConfirmOpen(false)}
                className={PORTAL_SECONDARY_BTN}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteUser}
                disabled={submitting}
                className={PORTAL_DANGER_SOLID_BTN}
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Excluir permanentemente</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
