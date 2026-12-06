"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { apiFetch } from "@/lib/api";

const forgotSchema = z.object({
  email: z.string().email("Informe um endereço de e-mail válido"),
});

type ForgotFormData = z.infer<typeof forgotSchema>;

export default function EsqueciSenhaPage() {
  const [submitted, setSubmitted] = React.useState(false);
  const [submittedEmail, setSubmittedEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotFormData>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (data: ForgotFormData) => {
    setLoading(true);
    setError(null);
    const cleanedEmail = data.email.trim();
    try {
      const res = await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: cleanedEmail }),
      });

      if (res.ok) {
        setSubmittedEmail(cleanedEmail);
        setSubmitted(true);
      } else {
        const body = await res.json().catch(() => ({}));
        setError(
          body?.message ??
            "Não foi possível processar sua solicitação. Tente novamente em instantes."
        );
      }
    } catch {
      setError("Erro de conexão. Verifique sua internet ou tente novamente.");
    } finally {
      setLoading(false);
    }
  };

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
        {submitted ? (
          <div className="text-center space-y-4">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200 mx-auto">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-serif font-bold text-2xl text-[#071A2D]">
              Verifique seu e-mail
            </h1>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
              Se <strong className="text-[#071A2D]">{submittedEmail}</strong> estiver cadastrado e ativo em nossa base, enviamos um link válido por <strong>30 minutos</strong> para você redefinir sua senha.
            </p>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
              Não encontrou? Confira a caixa de <strong>Spam / Lixo Eletrônico</strong> ou aguarde alguns minutos antes de solicitar novamente.
            </div>
            <div className="pt-2 flex flex-col gap-2.5">
              <Link
                href="/login"
                className="inline-flex items-center justify-center w-full h-11 rounded-md bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm shadow transition-colors"
              >
                Voltar para o Login
              </Link>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="text-xs font-semibold text-slate-600 hover:text-[#071A2D] underline py-1.5"
              >
                Tentar outro e-mail
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="text-center mb-6">
              <div className="inline-flex items-center justify-center h-10 w-10 rounded-xl bg-[#071A2D]/5 text-[#9A7B2C] mb-3 border border-[#071A2D]/10">
                <Mail className="h-5 w-5" aria-hidden="true" />
              </div>
              <h1 className="font-serif font-bold text-2xl text-[#071A2D]">
                Recuperar Senha
              </h1>
              <p className="text-xs sm:text-sm text-text-secondary mt-1.5 leading-relaxed">
                Informe o e-mail cadastrado na ASSEC para receber um link seguro de redefinição.
              </p>
            </div>

            {error && (
              <div
                className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs sm:text-sm text-red-700"
                role="alert"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <Input
                label="E-mail cadastrado"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="seu.email@exemplo.com"
                error={errors.email?.message}
                {...register("email")}
                className="w-full h-11"
              />

              <Button
                type="submit"
                loading={loading}
                className="w-full h-11 bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm shadow-md hover:shadow-lg active:scale-[0.99] transition-[background-color,box-shadow,transform] duration-150 animate-none"
              >
                Enviar Link de Redefinição
              </Button>
            </form>
          </>
        )}
      </Card>
    </main>
  );
}
