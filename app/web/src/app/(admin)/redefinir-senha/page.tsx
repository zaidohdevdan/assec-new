"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

const resetSchema = z
  .object({
    newPassword: z
      .string()
      .min(10, "A nova senha deve ter pelo menos 10 caracteres")
      .max(128, "A senha pode ter no máximo 128 caracteres"),
    confirmPassword: z.string().min(1, "Confirme sua nova senha"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
  });

type ResetFormData = z.infer<typeof resetSchema>;

function RedefinirSenhaContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() || "";

  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState(false);

  const newPassId = React.useId();
  const confirmPassId = React.useId();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<ResetFormData>({
    resolver: zodResolver(resetSchema),
  });

  const currentPasswordValue = watch("newPassword") || "";

  const onSubmit = async (data: ResetFormData) => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/auth/reset-password/confirm", {
        method: "POST",
        body: JSON.stringify({
          token,
          newPassword: data.newPassword,
        }),
      });

      if (res.ok) {
        setSuccess(true);
      } else {
        const body = await res.json().catch(() => ({}));
        setError(
          body?.message ??
            "Link de redefinição inválido ou expirado. Solicite um novo link."
        );
      }
    } catch {
      setError("Erro de conexão. Verifique sua internet ou tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-amber-50 text-amber-600 border border-amber-200 mx-auto">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-serif font-bold text-2xl text-[#071A2D]">
          Link Inválido ou Incompleto
        </h1>
        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
          O endereço acessado não contém um token de redefinição válido. Solicite um novo link por e-mail.
        </p>
        <div className="pt-2">
          <Link
            href="/esqueci-senha"
            className="inline-flex items-center justify-center w-full h-11 rounded-md bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm shadow transition-colors"
          >
            Solicitar Novo Link
          </Link>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 mx-auto">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="font-serif font-bold text-2xl text-[#071A2D]">
          Senha Atualizada!
        </h1>
        <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
          Sua nova senha foi cadastrada com segurança. Você já pode acessar o Portal do Associado.
        </p>
        <div className="pt-2">
          <Link
            href="/login"
            className="inline-flex items-center justify-center w-full h-11 rounded-md bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm shadow transition-colors"
          >
            Ir para o Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center h-10 w-10 rounded-xl bg-[#071A2D]/5 text-[#9A7B2C] mb-3 border border-[#071A2D]/10">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-serif font-bold text-2xl text-[#071A2D]">
          Criar Nova Senha
        </h1>
        <p className="text-xs sm:text-sm text-text-secondary mt-1.5 leading-relaxed">
          Escolha uma nova senha com pelo menos 10 caracteres para proteger sua conta.
        </p>
      </div>

      {error && (
        <div
          className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs sm:text-sm text-red-700 space-y-2"
          role="alert"
        >
          <p>{error}</p>
          <Link
            href="/esqueci-senha"
            className="inline-block font-bold underline text-red-800 hover:text-red-950"
          >
            Solicitar um novo link de redefinição
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="flex flex-col gap-1.5 w-full">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={newPassId}
              className="text-sm font-semibold text-text-primary"
            >
              Nova senha
            </label>
            <span
              className={`text-[11px] font-semibold ${
                currentPasswordValue.length >= 10
                  ? "text-emerald-600"
                  : "text-slate-400"
              }`}
            >
              {currentPasswordValue.length}/10+ caracteres
            </span>
          </div>
          <div className="relative">
            <input
              id={newPassId}
              type={showNewPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Mínimo de 10 caracteres"
              aria-invalid={errors.newPassword ? "true" : "false"}
              {...register("newPassword")}
              className={`flex h-11 w-full rounded-md border bg-bg-surface pl-3 pr-12 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                errors.newPassword
                  ? "border-red-500 focus-visible:ring-red-500"
                  : "border-border focus-visible:ring-border-focus"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((p) => !p)}
              aria-label={showNewPassword ? "Ocultar nova senha" : "Mostrar nova senha"}
              className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-r-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E2B47]"
            >
              {showNewPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.newPassword?.message && (
            <span className="text-xs font-medium text-red-600" role="alert">
              {errors.newPassword.message}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1.5 w-full">
          <label
            htmlFor={confirmPassId}
            className="text-sm font-semibold text-text-primary"
          >
            Confirmar nova senha
          </label>
          <div className="relative">
            <input
              id={confirmPassId}
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Repita a nova senha"
              aria-invalid={errors.confirmPassword ? "true" : "false"}
              {...register("confirmPassword")}
              className={`flex h-11 w-full rounded-md border bg-bg-surface pl-3 pr-12 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                errors.confirmPassword
                  ? "border-red-500 focus-visible:ring-red-500"
                  : "border-border focus-visible:ring-border-focus"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((p) => !p)}
              aria-label={
                showConfirmPassword
                  ? "Ocultar confirmação de senha"
                  : "Mostrar confirmação de senha"
              }
              className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-r-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E2B47]"
            >
              {showConfirmPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.confirmPassword?.message && (
            <span className="text-xs font-medium text-red-600" role="alert">
              {errors.confirmPassword.message}
            </span>
          )}
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            loading={loading}
            className="w-full h-11 bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm shadow-md hover:shadow-lg active:scale-[0.99] transition-[background-color,box-shadow,transform] duration-150 animate-none"
          >
            Salvar Nova Senha
          </Button>
        </div>
      </form>
    </>
  );
}

export default function RedefinirSenhaPage() {
  return (
    <main
      id="main-content"
      className="min-h-[100dvh] relative flex flex-col justify-center items-center px-4 pt-[calc(4.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] font-sans overflow-hidden bg-[#071A2D]"
    >
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat blur-[5px] scale-105 pointer-events-none opacity-45"
        style={{ backgroundImage: "url('/banner-header.webp')" }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-[#071A2D]/70 mix-blend-multiply pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#071A2D]/95 via-[#071A2D]/55 to-[#071A2D]/85 pointer-events-none"
        aria-hidden="true"
      />

      <div className="absolute top-[calc(1rem+env(safe-area-inset-top))] left-4 sm:left-6 z-20">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 text-white hover:text-[#D4AF37] font-semibold text-xs sm:text-sm transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl backdrop-blur-sm bg-white/10 border border-white/15"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          <span>Voltar para o Login</span>
        </Link>
      </div>

      <div className="flex flex-col items-center text-center mb-6 sm:mb-8 z-10">
        <Link
          href="/"
          className="flex flex-col items-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl p-1"
        >
          <Image
            src="/logo-transparent.webp"
            alt="Logotipo Oficial da ASSEC"
            width={80}
            height={80}
            className="h-16 sm:h-20 w-auto transition-transform duration-300 group-hover:scale-105 mb-3 drop-shadow-md"
            priority
          />
          <span className="font-serif font-extrabold text-2xl tracking-wider text-white leading-none">
            ASSEC
          </span>
          <span className="text-[9.5px] sm:text-[10px] uppercase tracking-widest text-[#D4AF37] font-bold mt-1.5 max-w-[280px] leading-tight drop-shadow">
            Associação dos Servidores da Segurança do Ceará
          </span>
        </Link>
      </div>

      <Card className="w-full max-w-md p-6 sm:p-8 bg-white/[0.97] backdrop-blur-md shadow-2xl rounded-2xl z-10 border border-white/25">
        <React.Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <div className="h-6 w-6 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
            </div>
          }
        >
          <RedefinirSenhaContent />
        </React.Suspense>
      </Card>
    </main>
  );
}
