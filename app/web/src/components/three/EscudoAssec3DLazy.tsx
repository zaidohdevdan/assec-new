"use client";

import dynamic from "next/dynamic";

export const EscudoAssec3DLazy = dynamic(
  () => import("./EscudoAssec3D").then((m) => m.EscudoAssec3D),
  {
    ssr: false,
    loading: () => (
      <div
        aria-label="Carregando escudo 3D oficial da ASSEC"
        className="min-h-[340px] sm:min-h-[380px] w-full rounded-2xl bg-gradient-to-br from-[#071A2D] via-[#0E2B47] to-[#051322] border border-[#D4AF37]/30 flex flex-col items-center justify-center gap-3 p-8 text-center"
      >
        <div className="h-8 w-8 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <span className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
          Carregando Brasão 3D...
        </span>
      </div>
    ),
  }
);
