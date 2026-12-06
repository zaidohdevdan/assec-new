import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Youtube,
} from "lucide-react";
import { CookieSettingsLink } from "@/components/ui/CookieBanner";
import { BackToTopButton } from "@/components/layout/BackToTopButton";

const Footer = () => {
  const currentYear = 2026;
  const whatsappUrl =
    "https://wa.me/5585999411411?text=" +
    encodeURIComponent(
      "Olá! Gostaria de tirar dúvidas sobre a associação à ASSEC."
    );
  const mapsUrl =
    "https://maps.google.com/?q=" +
    encodeURIComponent(
      "Av. Santos Dumont, 1510, Aldeota, Fortaleza - CE, 60150-161"
    );

  return (
    <footer
      className="relative bg-primary text-slate-200 font-sans overflow-hidden"
      role="contentinfo"
    >
      {/* Filete gradiente dourado no topo */}
      <div
        aria-hidden="true"
        className="h-px w-full bg-gradient-to-r from-transparent via-[#D4AF37]/60 to-transparent"
      />

      {/* Iluminação ambiente sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 h-72 w-72 rounded-full bg-[#D4AF37]/5 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10">
        {/* Faixa compacta de conversão */}
        <div className="mb-10 sm:mb-12 rounded-2xl bg-white/[0.04] border border-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm backdrop-blur-xs">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-accent">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Filiação Online em 1 Minuto</span>
            </div>
            <h2 className="font-serif font-bold text-lg sm:text-xl text-white leading-snug">
              Ainda não é associado à ASSEC?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
              Garanta proteção jurídica 24h, rede de convênios e carteira funcional digital para você e sua família.
            </p>
          </div>
          <Link
            href="/associe-se"
            className="inline-flex items-center justify-center gap-2 w-full sm:w-auto shrink-0 rounded-xl bg-accent hover:bg-accent-light text-primary font-bold text-xs sm:text-sm px-6 py-3.5 shadow-md transition-[background-color,transform,box-shadow] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
          >
            <span>Associe-se Agora</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        {/* Grid principal em 4 colunas proporcionais no desktop e layout compacto no mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Coluna 1: Marca, descrição & redes sociais */}
          <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-4">
            <Link
              href="/"
              aria-label="Ir para a página inicial da ASSEC"
              className="flex items-center gap-3.5 text-white focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none p-0.5 rounded group w-fit"
            >
              <Image
                src="/logo-transparent.webp"
                alt="Logotipo Oficial da ASSEC"
                width={56}
                height={56}
                className="h-14 w-auto transition-transform duration-200 ease-out-strong [@media(hover:hover)]:group-hover:scale-105"
              />

              <div
                className="h-10 w-[1.5px] bg-gradient-to-b from-accent via-accent/40 to-transparent self-center rounded-full opacity-85"
                aria-hidden="true"
              />

              <div className="flex flex-col justify-center">
                <span className="font-serif font-extrabold text-lg leading-none tracking-wider text-white group-hover:text-accent transition-colors duration-300">
                  ASSEC
                </span>
                <span className="text-[10px] sm:text-xs font-sans font-bold uppercase tracking-wider text-accent mt-1 block max-w-[280px] leading-tight">
                  Associação dos Servidores da Segurança do Ceará
                </span>
              </div>
            </Link>

            <p className="text-xs sm:text-[13px] leading-relaxed text-slate-300/90 font-normal max-w-sm">
              Transparência, representatividade e proteção real para policiais militares, civis, penais, bombeiros e peritos forenses em todo o Ceará.
            </p>

            {/* Botões sociais com área de toque mínima 44x44px para mobile/PWA */}
            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://instagram.com/assec.ceara"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram Oficial da ASSEC Ceará"
                className="h-11 w-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-slate-200 hover:text-accent hover:border-[#D4AF37]/60 hover:bg-white/[0.1] active:scale-[0.95] transition-[color,background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Instagram className="h-5 w-5" aria-hidden="true" />
              </a>
              <a
                href="https://www.youtube.com/@ASSEC-CE"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Canal do YouTube da ASSEC Ceará"
                className="h-11 w-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-slate-200 hover:text-accent hover:border-[#D4AF37]/60 hover:bg-white/[0.1] active:scale-[0.95] transition-[color,background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Youtube className="h-5 w-5" aria-hidden="true" />
              </a>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Atendimento via WhatsApp da ASSEC Ceará"
                className="h-11 w-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-slate-200 hover:text-[#25D366] hover:border-[#25D366]/60 hover:bg-white/[0.1] active:scale-[0.95] transition-[color,background-color,border-color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Sub-grid 2 colunas no mobile (< sm) para Institucional + Serviços */}
          <div className="grid grid-cols-2 gap-6 sm:contents">
            {/* Coluna 2: Institucional */}
            <nav aria-label="Links institucionais" className="lg:col-span-2">
              <h3 className="text-white font-bold text-xs uppercase tracking-widest mb-4 border-l-2 border-l-accent pl-2.5 py-0.5">
                Institucional
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <Link
                    href="/sobre"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Sobre Nós
                  </Link>
                </li>
                <li>
                  <Link
                    href="/beneficios"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Benefícios e Convênios
                  </Link>
                </li>
                <li>
                  <Link
                    href="/noticias"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Notícias e Avisos
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contato"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Fale Conosco
                  </Link>
                </li>
              </ul>
            </nav>

            {/* Coluna 3: Serviços */}
            <nav aria-label="Serviços para associados" className="lg:col-span-3">
              <h3 className="text-white font-bold text-xs uppercase tracking-widest mb-4 border-l-2 border-l-accent pl-2.5 py-0.5">
                Serviços
              </h3>
              <ul className="space-y-1.5 text-xs">
                <li>
                  <Link
                    href="/associe-se"
                    className="py-1 text-accent hover:text-accent-light font-bold transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Quero me Associar
                  </Link>
                </li>
                <li>
                  <Link
                    href="/login"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Área do Associado
                  </Link>
                </li>
                <li>
                  <Link
                    href="/validar-carteira"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Validar Carteira Digital
                  </Link>
                </li>
                <li>
                  <Link
                    href="/#assessoria-juridica"
                    className="py-1 text-slate-300 hover:text-accent transition-[color,transform] duration-150 ease-out-strong [@media(hover:hover)]:hover:translate-x-1 inline-block focus-visible:outline-none focus-visible:underline"
                  >
                    Plantão Jurídico 24h
                  </Link>
                </li>
              </ul>
            </nav>
          </div>

          {/* Coluna 4: Atendimento & Legal */}
          <div className="sm:col-span-2 lg:col-span-3 flex flex-col gap-4">
            <h3 className="text-white font-bold text-xs uppercase tracking-widest mb-0 border-l-2 border-l-accent pl-2.5 py-0.5">
              Atendimento e Legal
            </h3>

            <div className="flex flex-col gap-2.5 text-xs text-slate-300">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir endereço da sede da ASSEC no Google Maps"
                className="flex items-start gap-2.5 py-0.5 hover:text-accent transition-colors group"
              >
                <MapPin
                  className="h-4 w-4 shrink-0 text-accent mt-0.5"
                  aria-hidden="true"
                />
                <span className="leading-relaxed">
                  Av. Santos Dumont, 1510, Sala 805, Aldeota, Fortaleza - CE, CEP 60.150-161
                </span>
              </a>

              <a
                href="tel:85999411411"
                aria-label="Ligar para a ASSEC no número (85) 99941-1411"
                className="flex items-center gap-2.5 py-0.5 hover:text-accent transition-colors font-medium w-fit"
              >
                <Phone className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>(85) 99941-1411</span>
              </a>

              <a
                href="mailto:contato@assecce.com.br"
                aria-label="Enviar e-mail para contato@assecce.com.br"
                className="flex items-center gap-2.5 py-0.5 hover:text-accent transition-colors font-medium w-fit"
              >
                <Mail className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>contato@assecce.com.br</span>
              </a>
            </div>

            <div className="border-t border-white/10 pt-3.5 space-y-2 text-[11px] text-slate-300/90">
              <p className="leading-relaxed">
                Em conformidade com a LGPD.{" "}
                <Link
                  href="/politica-de-privacidade"
                  className="text-accent hover:text-accent-light font-semibold underline-offset-2 hover:underline focus-visible:outline-none focus-visible:underline"
                >
                  Política de Privacidade
                </Link>
              </p>

              <Link
                href="/acessibilidade"
                aria-label="Ver Declaração de Acessibilidade em conformidade com WCAG 2.2 AA"
                className="hover:text-accent transition-colors inline-flex items-center gap-2 py-0.5 focus-visible:outline-none focus-visible:underline"
              >
                <span
                  className="inline-block px-1.5 py-0.5 border border-accent rounded text-[9px] text-accent font-mono uppercase font-bold"
                  aria-hidden="true"
                >
                  WCAG 2.2 AA
                </span>
                <span>Declaração de Acessibilidade</span>
              </Link>

              <div className="pt-0.5">
                <CookieSettingsLink />
              </div>
            </div>
          </div>
        </div>

        {/* Barra inferior com contraste WCAG AA, CNPJ e botão Voltar ao Topo */}
        <div className="border-t border-white/10 mt-10 pt-6 flex flex-col lg:flex-row justify-between items-start sm:items-center gap-4 text-[11px] sm:text-xs text-slate-300/80">
          <p>© {currentYear} ASSEC Ceará. Todos os direitos reservados.</p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span
              className="text-slate-300/90"
              aria-label="CNPJ da ASSEC: 66.901.120/0001-78"
            >
              CNPJ: 66.901.120/0001-78
            </span>
            <span className="hidden sm:inline text-white/20" aria-hidden="true">
              |
            </span>
            <span>
              Desenvolvido por{" "}
              <a
                href="mailto:danfealmeidafilho@gmail.com"
                aria-label="Enviar e-mail para o desenvolvedor Daniel de Almeida"
                className="text-accent hover:text-accent-light font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent rounded px-0.5"
              >
                Daniel de Almeida
              </a>
            </span>
            <span className="hidden sm:inline text-white/20" aria-hidden="true">
              |
            </span>
            <BackToTopButton />
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
