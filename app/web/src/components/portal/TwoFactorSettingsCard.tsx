"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
    <Card className="p-6 sm:p-8 border-t-4 border-t-accent">
      <div className="border-b border-gray-100 pb-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-serif font-bold text-lg text-primary flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-accent-dark" />
            <span>Autenticação em Dois Fatores (2FA)</span>
          </h2>
          <p className="text-xs text-text-secondary mt-1">
            Proteção extra recomendada para contas administrativas (Google
            Authenticator, Authy, Microsoft Authenticator).
          </p>
        </div>

        <span
          className={`self-start sm:self-center text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
            status.enabled
              ? "bg-emerald-100 text-emerald-800"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          {status.enabled ? "2FA Ativado" : "2FA Desativado"}
        </span>
      </div>

      {successMsg && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded text-xs sm:text-sm text-emerald-700 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded text-xs sm:text-sm text-red-700 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {recoveryCodes && (
        <div className="mb-5 p-4 rounded-lg bg-amber-50 border border-amber-300 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-amber-900">
                Códigos de Recuperação (uso único)
              </h3>
              <p className="text-xs text-amber-800 mt-0.5">
                Estes códigos não serão exibidos novamente. Guarde-os em um local
                seguro para emergências.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyRecoveryCodes}
              className="text-xs bg-white shrink-0"
            >
              {copiedCodes ? (
                <>
                  <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                  Copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 mr-1" />
                  Copiar
                </>
              )}
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
            {recoveryCodes.map((c) => (
              <div
                key={c}
                className="bg-white border border-amber-200 rounded px-2.5 py-1.5 text-center font-bold text-primary"
              >
                {c}
              </div>
            ))}
          </div>
        </div>
      )}

      {!status.enabled && !setupData && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs text-text-secondary">
            <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Ative o 2FA para proteger dados sensíveis (CPF, matrícula e
              documentos de associados) contra vazamento de senha.
            </span>
          </div>
          <Button
            type="button"
            onClick={handleStartSetup}
            disabled={busy}
            className="bg-primary text-white hover:bg-primary-light font-bold text-xs uppercase tracking-widest shrink-0"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4 mr-1.5" />
            )}
            Configurar 2FA
          </Button>
        </div>
      )}

      {setupData && (
        <form onSubmit={handleConfirmEnable} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-gray-50 p-4 rounded-xl border border-gray-200">
            <div className="flex flex-col items-center gap-2 bg-white p-4 rounded-lg border border-gray-200 w-fit mx-auto">
              <QRCodeSVG value={setupData.otpauthUrl} size={172} level="M" />
              <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                Escaneie no app autenticador
              </span>
            </div>

            <div className="space-y-3 text-xs text-text-secondary">
              <p className="font-semibold text-primary">
                1. Abra seu aplicativo autenticador (Google Authenticator, Authy
                ou equivalente) e escaneie o QR Code ao lado.
              </p>
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block">
                  Ou digite a chave manualmente:
                </span>
                <div className="flex items-center gap-2">
                  <code className="flex-1 font-mono bg-white border border-gray-200 rounded px-2.5 py-1.5 text-primary font-bold break-all">
                    {setupData.secret}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopySecret}
                  >
                    {copiedSecret ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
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
              label="Senha Atual *"
              type="password"
              value={setupPassword}
              onChange={(e) => setSetupPassword(e.target.value)}
              placeholder="Confirme sua senha atual"
              required
            />
            <Input
              label="Código do Aplicativo (6 dígitos) *"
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

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSetupData(null)}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={busy}
              className="bg-accent text-primary hover:bg-accent-light font-bold text-xs uppercase tracking-widest border-none"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4 mr-1.5" />
              )}
              Ativar 2FA
            </Button>
          </div>
        </form>
      )}

      {status.enabled && manageMode === "none" && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-text-secondary space-y-1">
            <p className="flex items-center gap-1.5 text-emerald-700 font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Sua conta administrativa está protegida com TOTP.</span>
            </p>
            <p>
              Códigos de recuperação restantes:{" "}
              <strong className="text-primary">
                {status.remainingRecoveryCodes}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setManageMode("regenerate");
                setManagePassword("");
                setManageCode("");
                setErrorMsg(null);
              }}
              className="text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Gerar Novos Códigos
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setManageMode("disable");
                setManagePassword("");
                setManageCode("");
                setErrorMsg(null);
              }}
              className="text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50"
            >
              Desativar 2FA
            </Button>
          </div>
        </div>
      )}

      {status.enabled && manageMode !== "none" && (
        <form onSubmit={handleManageSubmit} className="space-y-4 pt-2">
          <p className="text-xs font-semibold text-primary">
            {manageMode === "disable"
              ? "Para desativar o 2FA, confirme sua senha atual e informe um código TOTP (ou código de recuperação):"
              : "Para gerar 8 novos códigos de recuperação (invalidando os anteriores), confirme sua senha e informe o código de 6 dígitos do aplicativo:"}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Senha Atual *"
              type="password"
              value={managePassword}
              onChange={(e) => setManagePassword(e.target.value)}
              placeholder="Sua senha atual"
              required
            />
            <Input
              label={
                manageMode === "disable"
                  ? "Código TOTP ou Recuperação *"
                  : "Código do Aplicativo (6 dígitos) *"
              }
              value={manageCode}
              onChange={(e) => setManageCode(e.target.value)}
              placeholder={manageMode === "disable" ? "000000 ou XXXX-XXXX" : "000000"}
              maxLength={16}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setManageMode("none")}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={busy}
              className={
                manageMode === "disable"
                  ? "bg-red-600 text-white hover:bg-red-700 font-bold text-xs uppercase tracking-widest"
                  : "bg-primary text-white hover:bg-primary-light font-bold text-xs uppercase tracking-widest"
              }
            >
              {busy && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
              {manageMode === "disable"
                ? "Confirmar Desativação"
                : "Gerar Códigos"}
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
