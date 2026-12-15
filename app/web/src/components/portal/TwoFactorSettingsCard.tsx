"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { QRCodeSVG } from "qrcode.react";
import {
  ShieldCheck,
  ShieldAlert,
  KeyRound,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import {
  PortalCard,
  StatusBadge,
  SettingsRowList,
  SettingsRow,
  PORTAL_PRIMARY_BTN,
  PORTAL_SECONDARY_BTN,
  PORTAL_DANGER_BTN,
  PORTAL_DANGER_SOLID_BTN,
} from "@/components/portal/ui";

interface TwoFactorStatusResponse {
  enabled: boolean;
  eligible: boolean;
  remainingRecoveryCodes: number;
}

interface SetupTwoFactorResponse {
  setupToken: string;
  secret: string;
  otpauthUrl: string;
}

export function TwoFactorSettingsCard() {
  const [status, setStatus] = React.useState<TwoFactorStatusResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  // Setup state
  const [setupData, setSetupData] = React.useState<SetupTwoFactorResponse | null>(
    null
  );
  const [setupCode, setSetupCode] = React.useState("");
  const [setupPassword, setSetupPassword] = React.useState("");
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[] | null>(null);
  const [copiedCodes, setCopiedCodes] = React.useState(false);
  const [copiedSecret, setCopiedSecret] = React.useState(false);

  // Manage (Disable / Regenerate) state
  const [manageMode, setManageMode] = React.useState<
    "none" | "disable" | "regenerate"
  >("none");
  const [managePassword, setManagePassword] = React.useState("");
  const [manageCode, setManageCode] = React.useState("");

  const loadStatus = React.useCallback(async () => {
    try {
      const res = await apiFetch("/auth/2fa/status");
      if (res.ok) {
        const data = (await res.json()) as TwoFactorStatusResponse;
        setStatus(data);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  if (loading || !status?.eligible) {
    return null;
  }

  const handleStartSetup = async () => {
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setRecoveryCodes(null);
    try {
      const res = await apiFetch("/auth/2fa/setup", { method: "POST" });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message ?? "Não foi possível iniciar a configuração.");
      }
      const data = (await res.json()) as SetupTwoFactorResponse;
      setSetupData(data);
      setSetupCode("");
      setSetupPassword("");
    } catch (err) {
      setErrorMsg((err as Error).message || "Erro ao iniciar 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupData) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const res = await apiFetch("/auth/2fa/enable", {
        method: "POST",
        body: JSON.stringify({
          setupToken: setupData.setupToken,
          code: setupCode.trim(),
          currentPassword: setupPassword,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message ?? "Código ou senha inválidos.");
      }
      const data = (await res.json()) as {
        enabled: boolean;
        recoveryCodes: string[];
      };
      setSetupData(null);
      setSetupCode("");
      setSetupPassword("");
      setRecoveryCodes(data.recoveryCodes);
      setSuccessMsg(
        "Autenticação em dois fatores (2FA) ativada! Guarde seus códigos de recuperação em local seguro."
      );
      await loadStatus();
    } catch (err) {
      setErrorMsg((err as Error).message || "Não foi possível ativar o 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const handleManageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (manageMode === "none") return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const endpoint =
        manageMode === "disable"
          ? "/auth/2fa/disable"
          : "/auth/2fa/recovery-codes/regenerate";

      const res = await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({
          currentPassword: managePassword,
          code: manageCode.trim(),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message ?? "Falha ao validar credenciais.");
      }

      if (manageMode === "regenerate") {
        const data = (await res.json()) as { recoveryCodes: string[] };
        setRecoveryCodes(data.recoveryCodes);
        setSuccessMsg("Novos códigos de recuperação gerados!");
      } else {
        setRecoveryCodes(null);
        setSuccessMsg("Autenticação em dois fatores desativada.");
      }

      setManageMode("none");
      setManagePassword("");
      setManageCode("");
      await loadStatus();
    } catch (err) {
      setErrorMsg((err as Error).message || "Erro ao atualizar 2FA.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecoveryCodes = async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopiedCodes(true);
      setTimeout(() => setCopiedCodes(false), 2500);
    } catch {
      // clipboard fallback omitted
    }
  };

  const handleCopySecret = async () => {
    if (!setupData) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <PortalCard
      title="Autenticação em dois fatores (2FA)"
      description="Proteção extra recomendada para contas administrativas (Google Authenticator, Authy, Microsoft Authenticator)."
      icon={<KeyRound className="h-4 w-4 text-[#1D4ED8]" />}
      action={
        <StatusBadge
          label={status.enabled ? "2FA ativado" : "2FA desativado"}
          variant={status.enabled ? "success" : "warning"}
        />
      }
    >
      {successMsg && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs sm:text-sm text-emerald-700 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs sm:text-sm text-rose-700 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {recoveryCodes && (
        <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-xs text-amber-900">
                Códigos de recuperação (uso único)
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">
                Estes códigos não serão exibidos novamente. Guarde-os em um local
                seguro para emergências.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyRecoveryCodes}
              className={PORTAL_SECONDARY_BTN}
            >
              {copiedCodes ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
            {recoveryCodes.map((c) => (
              <div
                key={c}
                className="bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-center font-semibold text-[#111827]"
              >
                {c}
              </div>
            ))}
          </div>
        </div>
      )}

      {!status.enabled && !setupData && (
        <SettingsRowList>
          <SettingsRow
            icon={<ShieldAlert className="h-4 w-4 text-amber-600" />}
            title="Proteção via aplicativo autenticador"
            description="Ative o 2FA para proteger dados sensíveis (CPF, matrícula e documentos de associados) contra vazamento de senha."
            action={
              <button
                type="button"
                onClick={handleStartSetup}
                disabled={busy}
                className={PORTAL_PRIMARY_BTN}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                <span>Configurar 2FA</span>
              </button>
            }
          />
        </SettingsRowList>
      )}

      {setupData && (
        <form onSubmit={handleConfirmEnable} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-[#FAFBFD] p-4 rounded-xl border border-[#E6E8F0]">
            <div className="flex flex-col items-center gap-2 bg-white p-4 rounded-xl border border-[#E6E8F0] w-fit mx-auto">
              <QRCodeSVG value={setupData.otpauthUrl} size={172} level="M" />
              <span className="text-[11px] font-medium text-[#6B7280]">
                Escaneie no app autenticador
              </span>
            </div>

            <div className="space-y-3 text-xs text-[#4B5563]">
              <p className="font-semibold text-[#111827]">
                1. Abra seu aplicativo autenticador (Google Authenticator, Authy
                ou equivalente) e escaneie o QR Code ao lado.
              </p>
              <div className="space-y-1">
                <span className="text-xs font-medium text-[#6B7280] block">
                  Ou digite a chave manualmente:
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 font-mono bg-white border border-[#D8DCE6] rounded-lg px-2.5 py-1.5 text-[#111827] font-semibold break-all">
                    {setupData.secret}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopySecret}
                    className={PORTAL_SECONDARY_BTN}
                  >
                    {copiedSecret ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <p>
                2. Confirme sua senha atual e o código de 6 dígitos exibido no
                aplicativo:
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Senha atual *"
              type="password"
              value={setupPassword}
              onChange={(e) => setSetupPassword(e.target.value)}
              placeholder="Confirme sua senha atual"
              required
            />
            <Input
              label="Código do aplicativo (6 dígitos) *"
              value={setupCode}
              onChange={(e) =>
                setSetupCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="000000"
              inputMode="numeric"
              maxLength={6}
              required
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#F0F1F6]">
            <button
              type="button"
              onClick={() => setSetupData(null)}
              disabled={busy}
              className={PORTAL_SECONDARY_BTN}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className={PORTAL_PRIMARY_BTN}
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Ativar 2FA</span>
            </button>
          </div>
        </form>
      )}

      {status.enabled && manageMode === "none" && (
        <SettingsRowList>
          <SettingsRow
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />}
            title="Autenticação TOTP ativa"
            description="Sua conta administrativa solicita um código temporário no login."
            meta={<StatusBadge label="Protegido" variant="success" />}
          />
          <SettingsRow
            icon={<RefreshCw className="h-4 w-4 text-[#1D4ED8]" />}
            title="Códigos de recuperação"
            description={`${status.remainingRecoveryCodes} código(s) restante(s) para acesso de emergência.`}
            action={
              <button
                type="button"
                onClick={() => {
                  setManageMode("regenerate");
                  setManagePassword("");
                  setManageCode("");
                  setErrorMsg(null);
                }}
                className={PORTAL_SECONDARY_BTN}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Gerar novos códigos</span>
              </button>
            }
          />
          <SettingsRow
            icon={<ShieldAlert className="h-4 w-4 text-rose-600" />}
            title="Desativar autenticação em dois fatores"
            description="Remove a exigência de código TOTP ao entrar nesta conta."
            action={
              <button
                type="button"
                onClick={() => {
                  setManageMode("disable");
                  setManagePassword("");
                  setManageCode("");
                  setErrorMsg(null);
                }}
                className={PORTAL_DANGER_BTN}
              >
                Desativar 2FA
              </button>
            }
          />
        </SettingsRowList>
      )}

      {status.enabled && manageMode !== "none" && (
        <form onSubmit={handleManageSubmit} className="space-y-4 pt-1">
          <p className="text-xs font-medium text-[#374151]">
            {manageMode === "disable"
              ? "Para desativar o 2FA, confirme sua senha atual e informe um código TOTP (ou código de recuperação):"
              : "Para gerar 8 novos códigos de recuperação (invalidando os anteriores), confirme sua senha e informe o código de 6 dígitos do aplicativo:"}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Senha atual *"
              type="password"
              value={managePassword}
              onChange={(e) => setManagePassword(e.target.value)}
              placeholder="Sua senha atual"
              required
            />
            <Input
              label={
                manageMode === "disable"
                  ? "Código TOTP ou recuperação *"
                  : "Código do aplicativo (6 dígitos) *"
              }
              value={manageCode}
              onChange={(e) => setManageCode(e.target.value)}
              placeholder={manageMode === "disable" ? "000000 ou XXXX-XXXX" : "000000"}
              maxLength={16}
              required
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-[#F0F1F6]">
            <button
              type="button"
              onClick={() => setManageMode("none")}
              disabled={busy}
              className={PORTAL_SECONDARY_BTN}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className={
                manageMode === "disable"
                  ? PORTAL_DANGER_SOLID_BTN
                  : PORTAL_PRIMARY_BTN
              }
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {manageMode === "disable"
                  ? "Confirmar desativação"
                  : "Gerar códigos"}
              </span>
            </button>
          </div>
        </form>
      )}
    </PortalCard>
  );
}
