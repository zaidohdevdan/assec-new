"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import {
  User,
  Camera,
  ShieldCheck,
  AlertCircle,
  Save,
  Loader2,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { User as UserType } from "@/lib/types";
import { compressImage, uploadImageDataUrl } from "@/lib/image";
import { usePortalUser } from "../../PortalUserContext";
import { TwoFactorSettingsCard } from "@/components/portal/TwoFactorSettingsCard";
import { PushNotificationsCard } from "@/components/portal/PushNotificationsCard";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PortalTableSkeleton,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_INPUT_CLS,
  PORTAL_LABEL_CLS,
} from "@/components/portal/ui";

const profileSchema = z.object({
  name: z.string().optional(),
  displayName: z.string().optional().or(z.literal("")),
  cpf: z.string().min(11, "CPF deve conter no mínimo 11 dígitos").optional().or(z.literal("")),
  rg: z.string().optional(),
  matricula: z.string().optional(),
  org: z.string().optional(),
});

type ProfileFormData = z.infer<typeof profileSchema>;

export default function PerfilPage() {
  const { user: contextUser, setUser: setContextUser } = usePortalUser();
  const [user, setUser] = React.useState<UserType | null>(contextUser);
  const [photoBase64, setPhotoBase64] = React.useState<string | null>(contextUser?.avatarUrl ?? null);
  const [photoError, setPhotoError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(!contextUser);
  const [submitting, setSubmitting] = React.useState(false);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  // Password Change State
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [pwdSubmitting, setPwdSubmitting] = React.useState(false);
  const [pwdSuccessMsg, setPwdSuccessMsg] = React.useState<string | null>(null);
  const [pwdErrorMsg, setPwdErrorMsg] = React.useState<string | null>(null);
  
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: "",
      displayName: "",
      cpf: "",
      rg: "",
      matricula: "",
      org: "",
    },
  });

  const fetchUserData = React.useCallback(async () => {
    try {
      const res = await apiFetch("/auth/me");
      if (res.ok) {
        const userData = await res.json();
        setUser(userData);
        setContextUser(userData);
        setPhotoBase64(userData.avatarUrl ?? null);
        reset({
          name: userData.name || "",
          displayName: userData.displayName || "",
          cpf: userData.cpf || "",
          rg: userData.rg || "",
          matricula: userData.matricula || "",
          org: userData.org || "",
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [reset, setContextUser]);

  React.useEffect(() => {
    if (contextUser) {
      setUser(contextUser);
      setPhotoBase64(contextUser.avatarUrl ?? null);
      reset({
        name: contextUser.name || "",
        displayName: contextUser.displayName || "",
        cpf: contextUser.cpf || "",
        rg: contextUser.rg || "",
        matricula: contextUser.matricula || "",
        org: contextUser.org || "",
      });
      setLoading(false);
      return;
    }
    void fetchUserData();
  }, [contextUser, fetchUserData, reset]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const base64String = await compressImage(file, {
        maxWidth: 400,
        maxHeight: 400,
        quality: 0.75,
        format: "image/webp",
      });
      const uploadedUrl = await uploadImageDataUrl(base64String, "avatars");
      setPhotoBase64(uploadedUrl);
    } catch (err) {
      console.error(err);
      setPhotoError((err as Error).message || "Erro ao processar imagem.");
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const onSubmit = async (data: ProfileFormData) => {
    setSuccessMsg(null);
    setSubmitError(null);
    setSubmitting(true);

    try {
      const payload = {
        ...data,
        avatarUrl: photoBase64,
      };

      const res = await apiFetch("/users/me", {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const updatedUser = await res.json();
        
        // Update user state and shared PortalUserContext (no localStorage PII)
        setUser(updatedUser);
        setContextUser(updatedUser);
        
        setSuccessMsg("Perfil atualizado com sucesso!");
        setTimeout(() => setSuccessMsg(null), 3000);
      } else {
        const errData = await res.json();
        setSubmitError(errData?.message ?? "Ocorreu um erro ao atualizar o perfil.");
      }
    } catch (err) {
      console.error("Error updating profile:", err);
      setSubmitError("Erro ao conectar ao servidor.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdSuccessMsg(null);
    setPwdErrorMsg(null);

    if (!currentPassword) {
      setPwdErrorMsg("Informe sua senha atual.");
      return;
    }
    if (newPassword.length < 10 || newPassword.length > 128) {
      setPwdErrorMsg("A nova senha deve ter entre 10 e 128 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdErrorMsg("A confirmação da nova senha não confere.");
      return;
    }

    setPwdSubmitting(true);
    try {
      const res = await apiFetch("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      if (res.ok) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
        setContextUser((prev) =>
          prev ? { ...prev, mustChangePassword: false } : prev
        );
        setPwdSuccessMsg("Senha alterada com sucesso!");
        setTimeout(() => setPwdSuccessMsg(null), 4000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setPwdErrorMsg(
          errData?.message ?? "Não foi possível alterar a senha."
        );
      }
    } catch {
      setPwdErrorMsg("Erro de conexão ao tentar alterar a senha.");
    } finally {
      setPwdSubmitting(false);
    }
  };

  const passwordChecks = [
    { label: "Mínimo de 10 caracteres", met: newPassword.length >= 10 },
    { label: "Máximo de 128 caracteres", met: newPassword.length > 0 && newPassword.length <= 128 },
    { label: "Uma letra maiúscula", met: /[A-Z]/.test(newPassword) },
    { label: "Uma letra minúscula", met: /[a-z]/.test(newPassword) },
    { label: "Um número", met: /\d/.test(newPassword) },
    {
      label: "Confirmação idêntica",
      met: newPassword.length > 0 && newPassword === confirmPassword,
    },
  ];

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <PortalPageHeader
          title="Meu perfil"
          description="Gerencie seus dados pessoais, segurança de acesso e preferências de notificação."
          breadcrumbs={[
            { label: "Portal", href: "/portal" },
            { label: "Meu perfil" },
          ]}
        />
        <PortalCard>
          <PortalTableSkeleton rows={5} cols={2} />
        </PortalCard>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <PortalPageHeader
        title="Meu perfil"
        description="Gerencie seus dados pessoais, foto de exibição, senha e recursos de segurança da conta."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Meu perfil" },
        ]}
      />

      {user?.mustChangePassword && (
        <div
          className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900 flex items-start gap-3"
          role="alert"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-semibold">Troca de senha obrigatória</p>
            <p className="text-xs mt-0.5 leading-relaxed">
              Sua senha foi redefinida pela administração da ASSEC. Por
              segurança, defina uma nova senha pessoal na seção{" "}
              <strong>Alterar senha</strong> abaixo para continuar navegando no
              portal.
            </p>
          </div>
        </div>
      )}

      {/* Card 1: Personal Info */}
      <PortalCard
        title="Informações pessoais"
        description="Atualize sua foto de perfil e nome de exibição no portal"
        icon={<User className="h-4 w-4 text-[#1D4ED8]" />}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          {successMsg && (
            <div
              className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-700 flex items-center gap-2"
              role="alert"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {submitError && (
            <div
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Avatar Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#F0F1F6]">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative group shrink-0">
                <div className="h-16 w-16 rounded-full border border-[#D8DCE6] bg-[#F5F6FA] overflow-hidden flex items-center justify-center">
                  {photoBase64 ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={photoBase64}
                      alt={user?.name || "Foto de perfil"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-7 w-7 text-[#9CA3AF]" />
                  )}
                </div>

                <button
                  type="button"
                  onClick={triggerFileInput}
                  className="absolute inset-0 bg-black/45 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 focus:outline-none"
                  aria-label="Alterar foto de perfil"
                >
                  <Camera className="h-4 w-4" />
                </button>
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-sm text-[#111827] truncate">
                    {user?.displayName || user?.name}
                  </p>
                  <StatusBadge label={user?.status || "Ativo"} variant="success" />
                </div>
                <p className="text-xs text-[#6B7280] truncate">{user?.email}</p>
                <p className="text-[11px] text-[#6B7280]">
                  JPG, PNG ou WebP · máximo de 1 MB
                </p>
                {photoError && (
                  <span className="text-xs text-rose-600 font-medium block">
                    {photoError}
                  </span>
                )}
              </div>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handlePhotoChange}
              accept="image/*"
              className="hidden"
            />

            <button
              type="button"
              onClick={triggerFileInput}
              className={PORTAL_SECONDARY_BTN}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Alterar foto</span>
            </button>
          </div>

          {/* Profile fields */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Nome de exibição / apelido"
                placeholder="Ex: Daniel, Sgt. Almeida"
                error={errors.displayName?.message}
                hint="Como você prefere ser chamado nos menus e saudações."
                {...register("displayName")}
              />

              <Input
                label="Nome completo oficial"
                placeholder="Nome civil do associado"
                error={errors.name?.message}
                readOnly
                className="bg-[#FAFBFD] cursor-not-allowed opacity-80"
                hint="Alteração cadastral restrita à administração"
                {...register("name")}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="CPF"
                placeholder="000.000.000-00"
                error={errors.cpf?.message}
                readOnly
                className="bg-[#FAFBFD] cursor-not-allowed opacity-80"
                hint="Alteração restrita à administração"
                {...register("cpf")}
              />
              <Input
                label="RG"
                placeholder="0000000000-0 SSP/CE"
                error={errors.rg?.message}
                readOnly
                className="bg-[#FAFBFD] cursor-not-allowed opacity-80"
                hint="Alteração restrita à administração"
                {...register("rg")}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Matrícula"
                placeholder="Digite o número da sua matrícula"
                error={errors.matricula?.message}
                readOnly
                className="bg-[#FAFBFD] cursor-not-allowed opacity-80"
                hint="Alteração restrita à administração"
                {...register("matricula")}
              />
              <Input
                label="Organização / cargo / patente"
                placeholder="Ex: Soldado - PM/CE"
                error={errors.org?.message}
                readOnly
                className="bg-[#FAFBFD] cursor-not-allowed opacity-80"
                hint="Alteração restrita à administração"
                {...register("org")}
              />
            </div>
          </div>

          <div className="border-t border-[#F0F1F6] pt-4 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className={PORTAL_PRIMARY_BTN}
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Salvar alterações</span>
            </button>
          </div>
        </form>
      </PortalCard>

      {/* Card 2: Password Change (Hostinger hPanel style) */}
      <PortalCard
        title="Alterar senha"
        description="Defina uma senha forte para proteger seu acesso ao portal. Mínimo obrigatório de 10 caracteres."
        icon={<Lock className="h-4 w-4 text-[#1D4ED8]" />}
      >
        <form onSubmit={handlePasswordChange} className="space-y-4">
          {pwdSuccessMsg && (
            <div
              className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-700 flex items-center gap-2"
              role="alert"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{pwdSuccessMsg}</span>
            </div>
          )}

          {pwdErrorMsg && (
            <div
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{pwdErrorMsg}</span>
            </div>
          )}

          <div>
            <label htmlFor="current-password" className={PORTAL_LABEL_CLS}>
              Senha atual
            </label>
            <input
              id="current-password"
              type="password"
              placeholder="Informe sua senha atual"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={PORTAL_INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-password" className={PORTAL_LABEL_CLS}>
                Nova senha
              </label>
              <div className="relative flex items-center">
                <input
                  id="new-password"
                  type={showNewPassword ? "text" : "password"}
                  placeholder="Mínimo 10 caracteres"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={`${PORTAL_INPUT_CLS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-2.5 p-1 text-[#6B7280] hover:text-[#111827]"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="confirm-password" className={PORTAL_LABEL_CLS}>
                Confirmar nova senha
              </label>
              <input
                id="confirm-password"
                type={showNewPassword ? "text" : "password"}
                placeholder="Repita a nova senha"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={PORTAL_INPUT_CLS}
              />
            </div>
          </div>

          {/* 2-Column Live Requirement Checklist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {passwordChecks.map((rule) => (
              <div
                key={rule.label}
                className={`flex items-center gap-2 text-xs ${
                  rule.met ? "text-emerald-700 font-medium" : "text-[#6B7280]"
                }`}
              >
                {rule.met ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-[#D1D5DB] shrink-0" />
                )}
                <span>{rule.label}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-[#F0F1F6] pt-4 flex justify-end">
            <button
              type="submit"
              disabled={pwdSubmitting}
              className={PORTAL_PRIMARY_BTN}
            >
              {pwdSubmitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>Atualizar senha</span>
            </button>
          </div>
        </form>
      </PortalCard>

      {/* Two-Factor Authentication (Admin/Leadership) */}
      <TwoFactorSettingsCard />

      {/* Push Notifications Opt-in */}
      <PushNotificationsCard />
    </div>
  );
}
