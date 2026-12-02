"use client";

import dynamic from "next/dynamic";
import type { CarteiraFuncional3DProps } from "./CarteiraFuncional3D";

export const CarteiraFuncional3DLazy = dynamic<CarteiraFuncional3DProps>(
  () => import("./CarteiraFuncional3D").then((m) => m.CarteiraFuncional3D),
  {
    ssr: false,
    loading: () => (
      <div
        aria-label="Carregando visualização 3D da carteira funcional"
        className="h-[300px] sm:h-[360px] w-full rounded-2xl bg-gradient-to-br from-[#071A2D] via-[#0E2B47] to-[#051322] border border-[#D4AF37]/30 flex flex-col items-center justify-center gap-3 text-center p-6"
      >
        <div className="h-8 w-8 rounded-full border-2 border-[#D4AF37] border-t-transparent animate-spin" />
        <span className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
          Carregando Carteira 3D...
        </span>
      </div>
    ),
  }
);
