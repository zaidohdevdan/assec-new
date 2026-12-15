"use client";

import * as React from "react";
import { Printer, CreditCard, ShieldCheck, HelpCircle, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { usePortalUser } from "../../PortalUserContext";
import { apiFetch } from "@/lib/api";
import type { Dependent, DependentRelationship } from "@/lib/types";
import {
  PortalPageHeader,
  PortalCard,
  StatusBadge,
  PORTAL_PRIMARY_BTN,
} from "@/components/portal/ui";

const RELATIONSHIP_LABELS: Record<DependentRelationship, string> = {
  CONJUGE: "Cônjuge",
  COMPANHEIRO: "Companheiro(a)",
  FILHO: "Filho",
  FILHA: "Filha",
  ENTEADO: "Enteado(a)",
  PAI: "Pai",
  MAE: "Mãe",
  OUTRO: "Outro",
};

export default function CarteiraPage() {
  const { user } = usePortalUser();
  const [validationUrl, setValidationUrl] = React.useState("");
  const [dependents, setDependents] = React.useState<Dependent[]>([]);
  const [pendingDependentsCount, setPendingDependentsCount] = React.useState(0);

  React.useEffect(() => {
    if (typeof window !== "undefined" && user?.id) {
      setValidationUrl(`${window.location.origin}/validar-carteira?id=${user.id}`);
    }
  }, [user?.id]);

  React.useEffect(() => {
    if (!user?.id) return;
    let active = true;
    apiFetch("/dependents/me")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: Dependent[]) => {
        if (active && Array.isArray(data)) {
          setDependents(
            data.filter((d) => d.active && d.status === "APROVADO")
          );
          setPendingDependentsCount(
            data.filter((d) => d.status === "PENDENTE").length
          );
        }
      })
      .catch(() => {
        // optional display on virtual card page
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (!user) {
    return null;
  }

  const handlePrint = () => {
    window.print();
  };

  const getInitials = (name: string) => {
    return name.substring(0, 2).toUpperCase();
  };

  // Check if profile is complete (essential fields for generating card)
  const isProfileComplete = 
    user.cpf && user.cpf.trim() !== "" &&
    user.rg && user.rg.trim() !== "" &&
    user.org && user.org.trim() !== "" &&
    user.matricula && user.matricula.trim() !== "";

  // Generate a mock barcode styling
  const barcodeLines = [
    2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 2, 1, 3, 2, 4, 1, 2, 3, 4, 1, 2, 2, 3, 1, 4, 2, 1, 3
  ];

  return (
    <div className="space-y-8 animate-none">
      <style jsx global>{`
        @media print {
          /* Remove margens e cabeçalhos de sistema na folha impressa */
          @page {
            margin: 0;
            size: A4 portrait;
          }
          body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          /* Esconder toda a interface do portal */
          body * {
            visibility: hidden;
          }
          /* Mostrar apenas o contêiner de impressão */
          #print-area, #print-area * {
            visibility: visible;
          }
          #print-area {
            position: absolute;
            left: 50% !important;
            top: 10% !important;
            transform: translateX(-50%) !important;
            width: 100% !important;
            max-width: 340px !important;
            display: flex !important;
            flex-direction: column !important;
            align-items: center !important;
            justify-content: center !important;
            gap: 25px !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          /* ISO 7810 ID-1 standard: 85.6mm × 54mm */
          #print-area .card-id {
            width: 85.6mm !important;
            height: 54mm !important;
            border-radius: 3mm !important;
          }
          /* Forçar cores de fundo nos navegadores */
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Top Header */}
      <PortalPageHeader
        className="no-print"
        title="Carteira virtual"
        description="Sua identificação oficial de associado ASSEC sempre com você."
        breadcrumbs={[
          { label: "Portal", href: "/portal" },
          { label: "Carteira virtual" },
        ]}
        actions={
          isProfileComplete ? (
            <button
              type="button"
              onClick={handlePrint}
              className={PORTAL_PRIMARY_BTN}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir / salvar PDF</span>
            </button>
          ) : undefined
        }
      />

      {!isProfileComplete ? (
        <PortalCard className="max-w-2xl mx-auto">
          <div className="py-4 text-center space-y-5">
            <div className="mx-auto h-12 w-12 bg-[#EFF4FF] text-[#1D4ED8] rounded-xl flex items-center justify-center">
              <CreditCard className="h-6 w-6" />
            </div>
            <div className="space-y-1.5 text-center">
              <h2 className="font-semibold text-lg text-[#111827]">
                Carteirinha bloqueada — cadastro incompleto
              </h2>
              <p className="text-sm text-[#6B7280] max-w-md mx-auto leading-relaxed">
                Para gerar a sua carteirinha virtual por completo, é obrigatório possuir todos os seguintes dados cadastrados no sistema: <strong>CPF, RG, Matrícula e Cargo/Organização</strong>.
              </p>
            </div>

            <div className="bg-[#FAFBFD] border border-[#E6E8F0] rounded-xl p-4 max-w-md mx-auto text-left space-y-2.5">
              <h3 className="text-xs font-semibold text-[#111827]">
                Campos obrigatórios ausentes:
              </h3>
              <ul className="space-y-1.5 text-xs font-medium">
                {(!user.cpf || user.cpf.trim() === "") && (
                  <li className="text-rose-600 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />
                    <span>CPF ausente</span>
                  </li>
                )}
                {(!user.rg || user.rg.trim() === "") && (
                  <li className="text-rose-600 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />
                    <span>RG ausente</span>
                  </li>
                )}
                {(!user.matricula || user.matricula.trim() === "") && (
                  <li className="text-rose-600 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />
                    <span>Matrícula ausente</span>
                  </li>
                )}
                {(!user.org || user.org.trim() === "") && (
                  <li className="text-rose-600 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-600 shrink-0" />
                    <span>Cargo / patente ausente</span>
                  </li>
                )}
              </ul>
            </div>

            <div className="text-xs text-[#6B7280] leading-relaxed max-w-md mx-auto text-center border-t border-[#F0F1F6] pt-4">
              Como estes dados são bloqueados para autoedição por motivos de segurança institucional, por favor entre em contato com a secretaria da ASSEC para regularizar seu cadastro:
              <div className="mt-2.5 flex flex-col sm:flex-row justify-center items-center gap-2 sm:gap-5 font-semibold text-[#111827]">
                <a href="tel:85999411411" className="hover:text-[#1D4ED8] transition-colors">(85) 99941-1411</a>
                <span className="hidden sm:inline text-[#D8DCE6]">|</span>
                <a href="mailto:contato@assecce.com.br" className="hover:text-[#1D4ED8] transition-colors">contato@assecce.com.br</a>
              </div>
            </div>
          </div>
        </PortalCard>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 items-start">
          {/* Printable Area containing Front and Back Cards */}
          <div id="print-area" className="col-span-1 xl:col-span-2 flex flex-col md:flex-row gap-6 justify-center">
            {/* FRONT OF THE CARD */}
            <div className="card-id w-[340px] h-[215px] rounded-xl bg-gradient-to-br from-primary via-secondary to-primary-light text-white p-4 flex flex-col justify-between shadow-2xl relative overflow-hidden border border-accent/40 shrink-0 animate-none">
              {/* Background design elements */}
              <div className="absolute right-[-20px] top-[-20px] w-36 h-36 bg-accent/5 rounded-full blur-xl pointer-events-none" />
              <div className="absolute left-[-20px] bottom-[-20px] w-36 h-36 bg-white/5 rounded-full blur-xl pointer-events-none" />

              {/* Background Watermark Logo */}
              <div className="absolute right-[-10px] bottom-[-10px] w-36 h-36 opacity-[0.06] pointer-events-none">
                <Image
                  src="/logo-transparent.webp"
                  alt="Watermark Logo"
                  width={144}
                  height={144}
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Card Header */}
              <div className="flex items-center justify-between border-b border-white/10 pb-2 relative z-10">
                <div className="flex items-center gap-2">
                  {/* Official Logo */}
                  <Image
                    src="/logo-transparent.webp"
                    alt="ASSEC Logo"
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain shrink-0"
                  />
                  <div className="flex flex-col text-left">
                    <span className="font-serif font-bold text-xs leading-none text-white tracking-wide">
                      ASSEC
                    </span>
                    <span className="text-[5.5px] uppercase tracking-wider text-accent-light leading-none mt-1 block max-w-[130px]">
                      Associação dos Servidores da Segurança do Ceará
                    </span>
                  </div>
                </div>
                <span className="text-[7px] font-semibold uppercase tracking-widest text-accent border border-accent/30 rounded px-1.5 py-0.5 bg-accent/5">
                  CARTEIRA DIGITAL
                </span>
              </div>

              {/* Card Body */}
              <div className="flex gap-3 my-2 items-center relative z-10">
                {/* Photo Area */}
                <div className="w-20 h-24 rounded-lg border-2 border-accent bg-slate-900/50 flex items-center justify-center shrink-0 overflow-hidden relative shadow-inner">
                  {user.photoUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={user.photoUrl}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-accent/60 w-full h-full p-2 relative">
                      <Image
                        src="/logo-transparent.webp"
                        alt="ASSEC Logo"
                        width={40}
                        height={40}
                        className="h-10 w-10 object-contain opacity-25 absolute"
                      />
                      <span className="font-bold text-lg leading-none relative z-10">{getInitials(user.name)}</span>
                      <span className="text-[6px] uppercase mt-1 relative z-10">Sem Foto</span>
                    </div>
                  )}
                </div>

                {/* Personal Info */}
                <div className="flex-1 min-w-0 text-left space-y-1.5">
                  <div>
                    <span className="text-[6px] text-gray-400 uppercase block leading-none">Nome do Associado</span>
                    <span className="text-xs font-bold text-white block truncate leading-tight uppercase font-sans mt-0.5">
                      {user.name}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[6px] text-gray-400 uppercase block leading-none">Cargo / Patente</span>
                      <span className="text-[9px] text-gray-200 block truncate font-medium mt-0.5">
                        {user.org}
                      </span>
                    </div>
                    <div>
                      <span className="text-[6px] text-gray-400 uppercase block leading-none">Matrícula</span>
                      <span className="text-[10px] font-mono font-bold text-accent block leading-none mt-0.5">
                        {user.matricula}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Footer */}
              <div className="flex justify-between items-end border-t border-white/10 pt-1.5 text-[7px] text-gray-400 relative z-10">
                <span>Emissão: {new Date(user.since || user.createdAt).toLocaleDateString("pt-BR")}</span>
                <span className="flex items-center gap-1 text-emerald-400 font-bold uppercase tracking-wider">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  ASSOCIADO ATIVO
                </span>
              </div>
            </div>

            {/* BACK OF THE CARD */}
            <div className="card-id w-[340px] h-[215px] rounded-xl bg-gradient-to-br from-primary via-secondary to-primary-light text-white p-4 flex flex-col justify-between shadow-2xl relative overflow-hidden border border-accent/40 shrink-0">
              {/* Background design elements */}
              <div className="absolute right-[-20px] bottom-[-20px] w-36 h-36 bg-accent/5 rounded-full blur-xl pointer-events-none" />
              <div className="absolute left-[-20px] top-[-20px] w-36 h-36 bg-white/5 rounded-full blur-xl pointer-events-none" />

              {/* Background Watermark Logo */}
              <div className="absolute left-[-10px] top-[-10px] w-36 h-36 opacity-[0.06] pointer-events-none">
                <Image
                  src="/logo-transparent.webp"
                  alt="Watermark Logo"
                  width={144}
                  height={144}
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="text-left relative z-10">
                <div className="flex justify-between items-center border-b border-white/10 pb-1">
                  <span className="text-[8px] font-bold text-accent-light uppercase tracking-wider block">
                    Disposições Gerais
                  </span>
                  <Image
                    src="/logo-transparent.webp"
                    alt="ASSEC Logo"
                    width={20}
                    height={20}
                    className="h-5 w-5 object-contain opacity-80"
                  />
                </div>
                <p className="text-[5.5px] text-gray-300 mt-1.5 leading-normal">
                  Esta carteira é de uso pessoal e intransferível, identificando o titular como associado da ASSEC. Apresente-a para usufruir de convênios, pousadas, assessoria jurídica e demais benefícios. Em caso de perda, solicite a segunda via à secretaria.
                </p>
              </div>

              {/* Back Details Grid */}
              <div className="grid grid-cols-3 gap-2 my-1.5 text-left bg-slate-900/60 p-2 rounded-lg border border-white/10 relative z-10 shadow-inner">
                <div>
                  <span className="text-[5.5px] text-gray-400 uppercase font-bold tracking-wider block">Identidade (RG)</span>
                  <span className="text-[9px] font-bold font-mono text-white tracking-wide">{user.rg}</span>
                </div>
                <div>
                  <span className="text-[5.5px] text-gray-400 uppercase font-bold tracking-wider block">CPF</span>
                  <span className="text-[9px] font-bold font-mono text-white tracking-wide">{user.cpf}</span>
                </div>
                <div>
                  <span className="text-[5.5px] text-gray-400 uppercase font-bold tracking-wider block">Situação</span>
                  <span className="text-[9px] font-bold text-emerald-400 uppercase tracking-wide flex items-center gap-1">
                    <span className="h-1 w-1 rounded-full bg-emerald-400 inline-block animate-pulse" />
                    ATIVO
                  </span>
                </div>
              </div>

              {/* Barcode and QR Code Row */}
              <div className="grid grid-cols-5 gap-2 relative z-10">
                {/* Barcode Column (3/5) */}
                <div className="col-span-3 flex flex-col items-center justify-between bg-white p-1.5 rounded-lg border border-gray-200 h-[50px] shadow-sm">
                  <div className="flex items-stretch h-5 gap-[1.5px] w-full max-w-[170px] justify-center pt-0.5">
                    {barcodeLines.slice(0, 27).map((width, idx) => (
                      <div
                        key={idx}
                        className="bg-black shrink-0"
                        style={{ width: `${width}px` }}
                      />
                    ))}
                  </div>
                  <span className="text-[6px] font-mono text-black font-bold uppercase tracking-wider leading-none mt-1">
                    {user.id ? user.id.substring(0, 18).toUpperCase() : "ASSEC-MEMBER"}
                  </span>
                </div>
                
                {/* QR Code Column (2/5) */}
                <div className="col-span-2 flex items-center justify-between gap-1 bg-white p-1.5 rounded-lg border border-gray-200 h-[50px] shadow-sm">
                  <div className="flex items-center justify-center flex-1">
                    {validationUrl ? (
                      <QRCodeSVG
                        value={validationUrl}
                        size={36}
                        bgColor="#ffffff"
                        fgColor="#000000"
                        level="M"
                      />
                    ) : (
                      <div className="h-9 w-9 bg-gray-100 animate-pulse rounded" />
                    )}
                  </div>
                  <div className="flex flex-col text-[4.5px] text-black text-left leading-normal font-sans font-bold shrink-0 pr-1 select-none">
                    <span>ESCANEIE</span>
                    <span>PARA</span>
                    <span className="text-primary font-black text-[5px]">VALIDAR</span>
                  </div>
                </div>
              </div>

              {/* Card back footer */}
              <div className="text-center text-[6px] text-gray-400 pt-1 border-t border-white/10 flex justify-between relative z-10 mt-1">
                <span>ASSEC - Todos os direitos reservados.</span>
                <span className="font-semibold text-white">CNPJ: 66.901.120/0001-78</span>
              </div>
            </div>
          </div>

          {/* Card info & download guides */}
          <div className="no-print col-span-1 space-y-5">
            <PortalCard
              title="Instruções de uso"
              icon={<ShieldCheck className="h-4 w-4 text-[#1D4ED8]" />}
            >
              <div className="space-y-3.5 text-sm text-[#4B5563] text-left leading-relaxed">
                <p className="text-xs">
                  Sua carteira digital contém dados para validar sua afiliação perante os parceiros da ASSEC.
                </p>
                <div className="flex items-start gap-2.5">
                  <div className="h-5 w-5 bg-[#EFF4FF] rounded-full flex items-center justify-center text-[#1D4ED8] shrink-0 font-semibold text-xs mt-0.5">1</div>
                  <p className="text-xs">Apresente-a diretamente no smartphone para obter descontos em pousadas e convênios credenciados.</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="h-5 w-5 bg-[#EFF4FF] rounded-full flex items-center justify-center text-[#1D4ED8] shrink-0 font-semibold text-xs mt-0.5">2</div>
                  <p className="text-xs">Para salvar em PDF ou imprimir, clique no botão superior e selecione &quot;Salvar como PDF&quot; nas opções de impressão.</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="h-5 w-5 bg-[#EFF4FF] rounded-full flex items-center justify-center text-[#1D4ED8] shrink-0 font-semibold text-xs mt-0.5">3</div>
                  <p className="text-xs">Verifique com a administração se sua foto oficial está cadastrada no documento.</p>
                </div>
              </div>
            </PortalCard>

            <PortalCard
              title={`Dependentes cobertos (${dependents.length})`}
              icon={<Users className="h-4 w-4 text-[#1D4ED8]" />}
              action={
                <Link
                  href="/portal/dependentes"
                  className="text-xs font-medium text-[#1D4ED8] hover:underline"
                >
                  Gerenciar
                </Link>
              }
            >
              {dependents.length === 0 ? (
                <p className="text-xs text-[#6B7280] leading-relaxed">
                  Nenhum dependente aprovado vinculado.{" "}
                  <Link href="/portal/dependentes" className="text-[#1D4ED8] font-medium hover:underline">
                    Cadastrar dependentes
                  </Link>{" "}
                  para estender seus benefícios.
                  {pendingDependentsCount > 0 && (
                    <span className="block mt-1.5 text-amber-700 font-medium">
                      ({pendingDependentsCount} aguardando análise de documentação)
                    </span>
                  )}
                </p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {dependents.map((dep) => (
                    <li
                      key={dep.id}
                      className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#FAFBFD] border border-[#E6E8F0]"
                    >
                      <span className="font-medium text-[#111827] truncate pr-2">
                        {dep.name}
                      </span>
                      <StatusBadge
                        label={RELATIONSHIP_LABELS[dep.relationship] ?? dep.relationship}
                        variant="info"
                        dot={false}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </PortalCard>

            <PortalCard
              title="Precisando de ajuda?"
              icon={<HelpCircle className="h-4 w-4 text-[#1D4ED8]" />}
            >
              <p className="text-xs text-[#4B5563] leading-relaxed">
                Caso seus dados cadastrais (CPF, RG, Matrícula) estejam incorretos ou desatualizados, solicite assistência diretamente na secretaria da associação.
              </p>
            </PortalCard>
          </div>
        </div>
      )}
    </div>
  );
}
