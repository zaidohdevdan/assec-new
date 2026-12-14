"use client";

import * as React from "react";
import * as THREE from "three";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { RotateCw, ShieldCheck } from "lucide-react";
import { createAssecCardModel } from "./createAssecCardModel";

gsap.registerPlugin(useGSAP);

export interface CarteiraFuncional3DProps {
  memberName?: string;
  roleLabel?: string;
  orgLabel?: string;
}

export function CarteiraFuncional3D({
  memberName,
  roleLabel,
  orgLabel,
}: CarteiraFuncional3DProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasHostRef = React.useRef<HTMLDivElement>(null);
  const cardGroupRef = React.useRef<THREE.Group | null>(null);
  const isDraggingRef = React.useRef(false);
  const targetRotRef = React.useRef({ x: 0.08, y: -0.22 });

  const [shouldMount, setShouldMount] = React.useState(false);
  const [isVisible, setIsVisible] = React.useState(false);
  const [isBackSide, setIsBackSide] = React.useState(false);
  const [webglFailed, setWebglFailed] = React.useState(false);

  const { contextSafe } = useGSAP({ scope: containerRef });

  // Observa proximidade para montar sob demanda e visibilidade para pausar o loop rAF
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldMount(true);
      setIsVisible(true);
      return;
    }

    const mountObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShouldMount(true);
          mountObserver.disconnect();
        }
      },
      { rootMargin: "150px" }
    );

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const anyVisible = entries.some((e) => e.isIntersecting);
        setIsVisible(anyVisible);
      },
      { threshold: 0.05 }
    );

    mountObserver.observe(el);
    visibilityObserver.observe(el);

    return () => {
      mountObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, []);

  // Configura cena Three.js, iluminação 3 pontos, Pointer Events e cleanup completo
  React.useEffect(() => {
    if (!shouldMount || webglFailed) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = host.clientWidth || 640;
    const height = host.clientHeight || 340;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const canvas = renderer.domElement;
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    canvas.style.touchAction = "pan-y";
    canvas.style.cursor = "grab";
    host.replaceChildren(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
    camera.position.set(0, 0, 5.4);

    // Iluminação institucional de 3 pontos
    const ambient = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambient);

    const keyGoldLight = new THREE.DirectionalLight(0xffe7a3, 1.85);
    keyGoldLight.position.set(3.5, 4.0, 5.0);
    scene.add(keyGoldLight);

    const rimBlueLight = new THREE.DirectionalLight(0x7fb4ff, 1.15);
    rimBlueLight.position.set(-4.5, 1.8, -3.2);
    scene.add(rimBlueLight);

    const frontFill = new THREE.PointLight(0xffffff, 0.8, 15);
    frontFill.position.set(0, 0.4, 4.5);
    scene.add(frontFill);

    const model = createAssecCardModel({ memberName, roleLabel, orgLabel });
    const cardGroup = model.group;
    cardGroup.rotation.set(targetRotRef.current.x, targetRotRef.current.y, 0);
    cardGroupRef.current = cardGroup;
    scene.add(cardGroup);

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    // ResizeObserver para responsividade
    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width === 0 || rect.height === 0) return;
      camera.aspect = rect.width / rect.height;
      // Afasta levemente a câmera em telas muito estreitas para o cartão não cortar nas bordas
      camera.position.z = rect.width < 430 ? 6.6 : 5.4;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
    });
    resizeObserver.observe(host);

    // Pointer Events para rotação 360° e inclinação controlada
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDraggingRef.current = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = "grabbing";
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture is unsupported
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      targetRotRef.current.y += dx * 0.011;
      targetRotRef.current.x = Math.max(
        -0.45,
        Math.min(0.45, targetRotRef.current.x + dy * 0.008)
      );

      cardGroup.rotation.y = targetRotRef.current.y;
      cardGroup.rotation.x = targetRotRef.current.x;

      const normY = ((cardGroup.rotation.y % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const back = normY > Math.PI * 0.5 && normY < Math.PI * 1.5;
      setIsBackSide((prev) => (prev !== back ? back : prev));
    };

    const endDrag = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      canvas.style.cursor = "grab";
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    // Loop rAF ativo apenas quando visível e aba ativa
    let rafId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    const renderLoop = (timestamp: number) => {
      if (!document.hidden && isVisible) {
        timer.update(timestamp);
        const t = timer.getElapsed();
        if (!reducedMotionQuery.matches && !isDraggingRef.current) {
          cardGroup.position.y = Math.sin(t * 1.4) * 0.045;
        } else {
          cardGroup.position.y = 0;
        }
        renderer.render(scene, camera);
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };

    // Render imediato do primeiro frame
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", endDrag);
      canvas.removeEventListener("pointercancel", endDrag);
      cardGroupRef.current = null;
      timer.dispose();
      model.dispose();
      renderer.dispose();
      host.replaceChildren();
    };
  }, [shouldMount, webglFailed, memberName, roleLabel, orgLabel, isVisible]);

  const handleFlip = contextSafe(() => {
    const nextBack = !isBackSide;
    setIsBackSide(nextBack);

    const card = cardGroupRef.current;
    if (!card) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const targetY = nextBack ? Math.PI - 0.16 : -0.22;
    const targetX = 0.08;
    targetRotRef.current = { x: targetX, y: targetY };

    gsap.to(card.rotation, {
      y: targetY,
      x: targetX,
      duration: prefersReduced ? 0.15 : 0.75,
      ease: "power3.out",
      overwrite: true,
    });
  });

  if (webglFailed) {
    return (
      <div
        ref={containerRef}
        className="h-[300px] sm:h-[360px] w-full relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#071A2D] via-[#0E2B47] to-[#051322] border border-[#D4AF37]/30 flex flex-col items-center justify-center p-6 text-white text-center"
      >
        <div className="w-full max-w-sm rounded-xl border border-[#D4AF37]/50 bg-[#071A2D]/95 p-5 shadow-2xl text-left">
          <div className="flex items-center justify-between mb-4">
            <span className="font-serif font-bold text-lg text-white">ASSEC</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37] bg-[#D4AF37]/15 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
              {isBackSide ? "Verso • QR Code" : "Carteira Digital"}
            </span>
          </div>
          {isBackSide ? (
            <div className="py-3 text-xs text-gray-300 space-y-1.5">
              <p className="font-semibold text-[#D4AF37]">Validação Oficial Online</p>
              <p>Aponte a câmera para o QR Code do associado em assecce.com.br/validar-carteira.</p>
            </div>
          ) : (
            <div className="py-2 space-y-1">
              <p className="text-xs text-gray-400 uppercase font-semibold">Titular Identificado</p>
              <p className="font-bold text-sm text-white">{memberName ?? "SERVIDOR ASSOCIADO"}</p>
              <p className="text-xs text-[#D4AF37] font-semibold">
                {roleLabel ?? "SEGURANÇA PÚBLICA • CE"}
              </p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setIsBackSide((prev) => !prev)}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 border border-[#D4AF37]/40 text-xs font-semibold text-white transition-colors"
        >
          <RotateCw className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>Virar Frente / Verso ({isBackSide ? "Verso" : "Frente"})</span>
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-[300px] sm:h-[360px] w-full relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#071A2D] via-[#0E2B47] to-[#051322] border border-[#D4AF37]/30 shadow-xl select-none"
    >
      {/* Brilho radial sutil de palco */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(212,175,55,0.12),transparent_65%)]"
      />

      {/* Indicador superior discreto */}
      <div className="pointer-events-none absolute top-3.5 left-4 right-4 z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#071A2D]/80 border border-white/15 text-[11px] font-semibold text-gray-200 backdrop-blur-sm">
          <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>Modelo 3D Interativo</span>
        </span>
        <span className="px-2.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[11px] font-bold uppercase tracking-wider text-[#F0C75E]">
          {isBackSide ? "Verso • QR Code" : "Frente"}
        </span>
      </div>

      {/* Host do canvas WebGL */}
      <div
        ref={canvasHostRef}
        className="w-full h-full relative z-0"
        aria-label="Visualização 3D interativa da Carteira Funcional Digital da ASSEC"
      />

      {/* Controles inferiores acessíveis */}
      <div className="absolute bottom-3.5 left-4 right-4 z-10 flex items-center justify-between gap-3 pointer-events-none">
        <span className="hidden sm:inline-block text-[11px] text-gray-300/85 bg-[#071A2D]/70 px-3 py-1.5 rounded-full border border-white/10 backdrop-blur-sm">
          Arraste para girar 360°
        </span>

        <button
          type="button"
          onClick={handleFlip}
          className="pointer-events-auto ml-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#071A2D]/90 hover:bg-[#0E2B47] border border-[#D4AF37]/50 text-xs font-semibold text-white shadow-lg backdrop-blur-sm transition-[background-color,border-color,transform] duration-150 ease-out-strong active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          aria-label={`Virar carteira funcional para ${isBackSide ? "frente" : "verso"}`}
        >
          <RotateCw className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>Virar Frente / Verso</span>
        </button>
      </div>
    </div>
  );
}
