"use client";

import * as React from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import {
  Bell,
  BellOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  Smartphone,
} from "lucide-react";

interface PushConfigResponse {
  configured: boolean;
  publicKey: string | null;
  subscribedCount: number;
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

export function PushNotificationsCard() {
  const [supported, setSupported] = React.useState(false);
  const [isIOS, setIsIOS] = React.useState(false);
  const [isStandalone, setIsStandalone] = React.useState(false);
  const [permission, setPermission] = React.useState<NotificationPermission>("default");
  const [config, setConfig] = React.useState<PushConfigResponse | null>(null);
  const [hasLocalSubscription, setHasLocalSubscription] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const loadState = React.useCallback(async () => {
    setErrorMsg(null);
    const hasSupport =
      typeof window !== "undefined" &&
      "Notification" in window &&
      "serviceWorker" in navigator &&
      "PushManager" in window;
    setSupported(hasSupport);

    if (typeof window !== "undefined") {
      const ua = window.navigator.userAgent.toLowerCase();
      setIsIOS(/iphone|ipad|ipod/.test(ua));
      setIsStandalone(
        window.matchMedia("(display-mode: standalone)").matches ||
          ("standalone" in navigator &&
            (navigator as Navigator & { standalone?: boolean }).standalone === true)
      );
      if ("Notification" in window) {
        setPermission(Notification.permission);
      }
    }

    try {
      const res = await apiFetch("/push/config");
      if (res.ok) {
        const data = (await res.json()) as PushConfigResponse;
        setConfig(data);
      }
    } catch {
      // keep silent if unreachable
    }

    if (hasSupport) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        setHasLocalSubscription(!!sub);
      } catch {
        setHasLocalSubscription(false);
      }
    }

    setLoading(false);
  }, []);

  React.useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleEnable = async () => {
    if (!config?.configured || !config.publicKey) {
      setErrorMsg("As notificações Push ainda não foram ativadas no servidor.");
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);

    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);

      if (perm !== "granted") {
        setErrorMsg(
          "Permissão de notificação negada no navegador. Você pode liberar nas configurações do site."
        );
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(config.publicKey),
        });
      }

      const subJson = subscription.toJSON();
      if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
        throw new Error("Não foi possível obter as chaves de notificação do navegador.");
      }

      const saveRes = await apiFetch("/push/subscribe", {
        method: "POST",
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
        }),
      });

      if (!saveRes.ok) {
        const err = await saveRes.json().catch(() => null);
        throw new Error(err?.message ?? "Falha ao registrar dispositivo no servidor.");
      }

      setStatusMsg("Notificações Push ativadas neste dispositivo!");
      await loadState();
    } catch (err) {
      setErrorMsg(
        (err as Error).message || "Não foi possível ativar as notificações neste dispositivo."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);

    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await apiFetch("/push/subscribe", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setHasLocalSubscription(false);
      setStatusMsg("Notificações desativadas para este dispositivo.");
      await loadState();
    } catch {
      setErrorMsg("Erro ao desativar notificações neste dispositivo.");
    } finally {
      setBusy(false);
    }
  };

  const handleSendTest = async () => {
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);

    try {
      const res = await apiFetch("/push/test", { method: "POST" });
      if (!res.ok) {
        throw new Error("Não foi possível enviar a notificação de teste.");
      }
      const result = (await res.json()) as { sent: number };
      if (result.sent > 0) {
        setStatusMsg("Notificação de teste enviada! Verifique os alertas do sistema.");
      } else {
        setErrorMsg("Nenhum dispositivo ativo encontrado para receber o teste.");
      }
    } catch (err) {
      setErrorMsg((err as Error).message || "Erro ao testar notificação.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 sm:p-8">
      <div className="border-b border-gray-100 pb-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-serif font-bold text-lg text-primary flex items-center gap-2">
            <Bell className="h-5 w-5 text-accent-dark" />
            <span>Notificações Push no Dispositivo</span>
          </h2>
          <p className="text-xs text-text-secondary mt-1">
            Receba avisos instantâneos sobre notícias oficiais, agendamentos e status de dependentes.
          </p>
        </div>

        {!loading && (
          <span
            className={`self-start sm:self-center text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
              hasLocalSubscription
                ? "bg-emerald-100 text-emerald-800"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {hasLocalSubscription ? "Ativo neste dispositivo" : "Desativado"}
          </span>
        )}
      </div>

      {statusMsg && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded text-xs sm:text-sm text-emerald-700 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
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

      {isIOS && !isStandalone && (
        <div className="mb-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <Smartphone className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            No iPhone/iPad (iOS), a Apple exige que você abra o site pelo{" "}
            <strong>Safari → Compartilhar → Adicionar à Tela de Início</strong>{" "}
            para habilitar notificações Push no app instalado.
          </span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-text-muted py-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Verificando suporte a notificações...</span>
        </div>
      ) : !supported ? (
        <p className="text-xs text-text-secondary">
          Este navegador ou contexto não oferece suporte a notificações Web Push.
        </p>
      ) : !config?.configured ? (
        <p className="text-xs text-text-secondary">
          As notificações Push aguardam configuração das chaves VAPID no servidor.
        </p>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-text-secondary space-y-1">
            <p>
              Permissão do navegador:{" "}
              <strong className="text-primary">
                {permission === "granted"
                  ? "Autorizada"
                  : permission === "denied"
                  ? "Bloqueada"
                  : "Não solicitada"}
              </strong>
            </p>
            <p>
              Dispositivos vinculados à sua conta:{" "}
              <strong className="text-primary">{config.subscribedCount}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {!hasLocalSubscription ? (
              <Button
                type="button"
                onClick={handleEnable}
                disabled={busy}
                className="bg-accent text-primary hover:bg-accent-light font-bold text-xs uppercase tracking-widest border-none"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Bell className="h-4 w-4 mr-1.5" />
                )}
                Ativar Notificações
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSendTest}
                  disabled={busy}
                  className="text-xs font-semibold"
                >
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                  Testar Alerta
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDisable}
                  disabled={busy}
                  className="text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50"
                >
                  <BellOff className="h-3.5 w-3.5 mr-1.5" />
                  Desativar neste aparelho
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
