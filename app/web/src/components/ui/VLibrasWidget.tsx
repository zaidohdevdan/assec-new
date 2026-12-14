"use client";

import * as React from "react";
import Script from "next/script";

declare global {
  interface Window {
    VLibras?: {
      Widget: new (appUrl: string) => unknown;
    };
  }
}

let vlibrasInitialized = false;

function initVLibrasWidget() {
  if (vlibrasInitialized || typeof window === "undefined") return;
  if (!window.VLibras?.Widget) return;

  try {
    new window.VLibras.Widget("https://vlibras.gov.br/app");
    vlibrasInitialized = true;
  } catch (err) {
    console.warn("[VLibras] Falha ao inicializar widget:", err);
  }
}

export function VLibrasWidget() {
  React.useEffect(() => {
    initVLibrasWidget();
  }, []);

  const vwRootProps = {
    vw: "true",
    className: "enabled",
  } as React.HTMLAttributes<HTMLDivElement>;

  const vwButtonProps = {
    "vw-access-button": "true",
    className: "active",
  } as React.HTMLAttributes<HTMLDivElement>;

  const vwWrapperProps = {
    "vw-plugin-wrapper": "true",
  } as React.HTMLAttributes<HTMLDivElement>;

  return (
    <>
      <div {...vwRootProps}>
        <div {...vwButtonProps} />
        <div {...vwWrapperProps}>
          <div className="vw-plugin-top-wrapper" />
        </div>
      </div>

      <Script
        id="vlibras-plugin-script"
        src="https://vlibras.gov.br/app/vlibras-plugin.js"
        strategy="lazyOnload"
        onLoad={initVLibrasWidget}
      />
    </>
  );
}
