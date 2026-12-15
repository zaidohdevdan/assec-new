"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { apiFetch } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email("Endereço de e-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
});

type LoginFormData = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [capsLockOn, setCapsLockOn] = React.useState(false);
  const [challengeToken, setChallengeToken] = React.useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = React.useState("");

  const passwordInputId = React.useId();
  const passwordErrorId = `${passwordInputId}-error`;

  // Check for an existing session by calling /auth/me (uses the HttpOnly cookie)
  React.useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
          for (const registration of registrations) {
            registration.unregister();
          }
        });
      }
      if ("caches" in window) {
        caches.keys().then((keys) => {
          keys.forEach((k) => caches.delete(k));
        });
      }
    }

    const checkSession = async () => {
      const hasSessionHint =
        typeof document !== "undefined" &&
        document.cookie.split(";").some((c) => c.trim().startsWith("assec_csrf="));
      if (!hasSessionHint) {
        return;
      }

      try {
        const res = await apiFetch("/auth/me", {
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const user = await res.json();
          if (user?.role === "ADMIN") {
            router.push("/dashboard");
          } else {
            router.push("/portal");
          }
        }
      } catch {
        // Network error or no session — stay on login page
      }
    };
    void checkSession();
  }, [router]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState("CapsLock"));
  };

  const onSubmit = async (data: LoginFormData) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: data.email.trim(),
          password: data.password,
        }),
      });

      if (res.ok) {
        const body = await res.json();
        try {
          localStorage.removeItem("user");
          localStorage.removeItem("token");
        } catch {
          // ignore storage errors
        }

        if (body.requiresTwoFactor && body.challengeToken) {
          setChallengeToken(body.challengeToken);
          setTwoFactorCode("");
          return;
        }

        if (body.user?.mustChangePassword) {
          router.push("/portal/perfil");
          return;
        }

        const userRole = body.user?.role ?? "USER";
        if (userRole === "ADMIN") {
          router.push("/dashboard");
        } else {
          router.push("/portal");
        }
      } else {
        const errBody = await res.json().catch(() => ({}));
        setError(errBody?.message ?? "E-mail ou senha incorretos.");
      }
    } catch {
      setError("Erro de conexão. Verifique se o servidor do backend está ativo.");
    } finally {
      setLoading(false);
    }
  };

  const handleTwoFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken || !twoFactorCode.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/auth/login/2fa", {
        method: "POST",
        body: JSON.stringify({
          challengeToken,
          code: twoFactorCode.trim(),
        }),
      });

      if (res.ok) {
        const body = await res.json();
        try {
          localStorage.removeItem("user");
          localStorage.removeItem("token");
        } catch {
          // ignore
        }

        if (body.user?.mustChangePassword) {
          router.push("/portal/perfil");
          return;
        }

        const userRole = body.user?.role ?? "USER";
        if (userRole === "ADMIN") {
          router.push("/dashboard");
        } else {
          router.push("/portal");
        }
      } else {
        const errBody = await res.json().catch(() => ({}));
        setError(errBody?.message ?? "Código de verificação inválido.");
      }
    } catch {
      setError("Erro de conexão. Verifique se o servidor do backend está ativo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      id="main-content"
      className="min-h-[100dvh] relative flex flex-col justify-center items-center px-4 pt-[calc(4.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] font-sans overflow-hidden bg-[#071A2D]"
    >
      {/* Background Image with Dark Navy Overlay (explicit hex for Tailwind v3 alpha) */}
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

      {/* Navigation back to main site */}
      <div className="absolute top-[calc(1rem+env(safe-area-inset-top))] left-4 sm:left-6 z-20">
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 text-white hover:text-[#D4AF37] font-semibold text-xs sm:text-sm transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-xl backdrop-blur-sm bg-white/10 border border-white/15"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          <span>Voltar para o Site</span>
        </Link>
      </div>

      {/* Institutional Identification */}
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

      {/* Login Form Card */}
      <Card className="w-full max-w-md p-6 sm:p-8 bg-white/[0.97] backdrop-blur-md shadow-2xl rounded-2xl z-10 border border-white/25">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center h-10 w-10 rounded-xl bg-[#071A2D]/5 text-[#9A7B2C] mb-3 border border-[#071A2D]/10">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-serif font-bold text-2xl text-[#071A2D]">
            Portal do Associado
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Acesse sua carteira digital, agendamentos e benefícios
          </p>
        </div>

        {error && (
          <div
            className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs sm:text-sm text-red-700 flex items-start gap-2.5"
            role="alert"
          >
            <svg
              className="h-5 w-5 shrink-0 text-red-600 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {challengeToken ? (
          <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
            <div className="p-3.5 rounded-lg bg-[#071A2D]/5 border border-[#071A2D]/15 text-xs text-text-secondary flex items-start gap-2.5">
              <KeyRound className="h-4 w-4 text-[#9A7B2C] shrink-0 mt-0.5" />
              <span>
                Digite o código de 6 dígitos gerado no seu aplicativo
                autenticador (ou um código de recuperação de emergência).
              </span>
            </div>

            <Input
              label="Código de Verificação (2FA)"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value)}
              placeholder="000000 ou XXXX-XXXX"
              autoComplete="one-time-code"
              maxLength={16}
              required
              className="w-full h-11 font-mono tracking-widest text-center"
            />

            <div className="flex flex-col gap-2 pt-1">
              <Button
                type="submit"
                loading={loading}
                className="w-full h-11 bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm sm:text-base shadow-md hover:shadow-lg transition-[background-color,box-shadow,transform] duration-150 animate-none"
              >
                Verificar e Entrar
              </Button>
              <button
                type="button"
                onClick={() => {
                  setChallengeToken(null);
                  setTwoFactorCode("");
                  setError(null);
                }}
                className="text-xs font-semibold text-text-secondary hover:text-primary py-1.5"
              >
                Voltar para e-mail e senha
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="E-mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="associado@assecce.com.br"
            error={errors.email?.message}
            {...register("email")}
            className="w-full h-11"
          />

          <div className="flex flex-col gap-1.5 w-full">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={passwordInputId}
                className="text-sm font-semibold text-text-primary"
              >
                Senha
              </label>
              <Link
                href="/esqueci-senha"
                className="text-xs font-semibold text-[#0E2B47] hover:text-[#9A7B2C] hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E2B47] rounded px-1 py-0.5"
              >
                Esqueci minha senha
              </Link>
            </div>

            <div className="relative">
              <input
                id={passwordInputId}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Digite sua senha"
                aria-invalid={errors.password ? "true" : "false"}
                aria-describedby={errors.password ? passwordErrorId : undefined}
                onKeyUp={handlePasswordKeyEvent}
                onKeyDown={handlePasswordKeyEvent}
                {...register("password")}
                className={`flex h-11 w-full rounded-md border bg-bg-surface pl-3 pr-12 py-2 text-sm text-text-primary placeholder:text-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  errors.password
                    ? "border-red-500 focus-visible:ring-red-500"
                    : "border-border focus-visible:ring-border-focus"
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-r-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E2B47]"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            {capsLockOn && (
              <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded px-2.5 py-1">
                Caps Lock ativado — atenção às letras maiúsculas.
              </p>
            )}

            {errors.password?.message && (
              <span
                id={passwordErrorId}
                className="flex items-center gap-1 text-xs font-medium text-red-600 mt-0.5"
                role="alert"
              >
                {errors.password.message}
              </span>
            )}
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              loading={loading}
              className="w-full h-11 bg-[#D4AF37] hover:bg-[#E5C158] text-[#071A2D] font-bold text-sm sm:text-base shadow-md hover:shadow-lg active:scale-[0.99] transition-[background-color,box-shadow,transform] duration-150 animate-none"
            >
              Entrar
            </Button>
          </div>
        </form>
        )}

        {/* Card Footer: Security + Association CTA */}
        <div className="mt-6 pt-5 border-t border-slate-200 space-y-3 text-center">
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>Ambiente protegido &bull; Dados em conformidade com a LGPD</span>
          </div>

          <p className="text-xs text-text-secondary">
            Ainda não é associado?{" "}
            <Link
              href="/associe-se"
              className="inline-flex items-center gap-1 font-bold text-[#071A2D] hover:text-[#9A7B2C] underline-offset-2 hover:underline"
            >
              <span>Associe-se agora</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </p>
        </div>
      </Card>
    </main>
  );
}
