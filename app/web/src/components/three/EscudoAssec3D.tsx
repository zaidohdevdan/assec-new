"use client";

import * as React from "react";
import * as THREE from "three";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { RotateCw, Shield } from "lucide-react";
import { createAssecShieldModel } from "./createAssecShieldModel";

gsap.registerPlugin(ScrollTrigger, useGSAP);

export function EscudoAssec3D() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasHostRef = React.useRef<HTMLDivElement>(null);
  const shieldGroupRef = React.useRef<THREE.Group | null>(null);
  const isDraggingRef = React.useRef(false);
  const scrollRotationRef = React.useRef(0);
  const dragOffsetRef = React.useRef({ x: 0.06, y: -0.18 });
  const flipOffsetRef = React.useRef(0);

  const [shouldMount, setShouldMount] = React.useState(false);
  const [isVisible, setIsVisible] = React.useState(false);
  const [isBackSide, setIsBackSide] = React.useState(false);
  const [webglFailed, setWebglFailed] = React.useState(false);

  // ScrollTrigger acopla rotação sutil do escudo ao scroll da página
  const { contextSafe } = useGSAP(
    () => {
      if (!containerRef.current || typeof window === "undefined") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const proxy = { rot: -0.35 };
      scrollRotationRef.current = proxy.rot;

      gsap.to(proxy, {
        rot: 0.35,
        ease: "none",
        scrollTrigger: {
          trigger: containerRef.current,
          start: "top bottom",
          end: "bottom top",
          scrub: 0.6,
        },
        onUpdate: () => {
          scrollRotationRef.current = proxy.rot;
        },
      });
    },
    { scope: containerRef }
  );

  // IntersectionObserver: monta WebGL sob demanda e pausa rAF fora da viewport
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
        setIsVisible(entries.some((e) => e.isIntersecting));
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

  React.useEffect(() => {
    if (!shouldMount || webglFailed) return;
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = host.clientWidth || 440;
    const height = host.clientHeight || 360;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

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
    const ambient = new THREE.AmbientLight(0xffffff, 0.95);
    scene.add(ambient);

    const keyGoldLight = new THREE.DirectionalLight(0xffe6a0, 1.9);
    keyGoldLight.position.set(3.5, 4.2, 5.0);
    scene.add(keyGoldLight);

    const rimBlueLight = new THREE.DirectionalLight(0x7fb4ff, 1.2);
    rimBlueLight.position.set(-4.2, 2.0, -3.5);
    scene.add(rimBlueLight);

    const frontFill = new THREE.PointLight(0xffffff, 0.85, 16);
    frontFill.position.set(0, 0.4, 4.6);
    scene.add(frontFill);

    const model = createAssecShieldModel();
    const shieldGroup = model.group;
    shieldGroupRef.current = shieldGroup;
    scene.add(shieldGroup);

    const haloRing = (shieldGroup.userData.rig?.haloRing as THREE.Mesh | undefined) ?? null;
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width === 0 || rect.height === 0) return;
      camera.aspect = rect.width / rect.height;
      camera.position.z = rect.width < 360 ? 6.2 : 5.4;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
    });
    resizeObserver.observe(host);

    // Pointer Events para giro manual 360°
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
        // ignore if unsupported
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      dragOffsetRef.current.y += dx * 0.011;
      dragOffsetRef.current.x = Math.max(
        -0.42,
        Math.min(0.42, dragOffsetRef.current.x + dy * 0.008)
      );

      const totalY = dragOffsetRef.current.y + flipOffsetRef.current;
      const normY = ((totalY % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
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

    let rafId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    const renderLoop = (timestamp: number) => {
      if (!document.hidden && isVisible) {
        timer.update(timestamp);
        const t = timer.getElapsed();
        const scrollTerm =
          reducedMotionQuery.matches || isDraggingRef.current ? 0 : scrollRotationRef.current;

        shieldGroup.rotation.y = dragOffsetRef.current.y + flipOffsetRef.current + scrollTerm;
        shieldGroup.rotation.x = dragOffsetRef.current.x;

        if (!reducedMotionQuery.matches && !isDraggingRef.current) {
          shieldGroup.position.y = Math.sin(t * 1.25) * 0.04;
          if (haloRing) {
            haloRing.rotation.z = t * 0.14;
          }
        } else {
          shieldGroup.position.y = 0;
        }

        renderer.render(scene, camera);
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", endDrag);
      canvas.removeEventListener("pointercancel", endDrag);
      shieldGroupRef.current = null;
      timer.dispose();
      model.dispose();
      renderer.dispose();
      host.replaceChildren();
    };
  }, [shouldMount, webglFailed, isVisible]);

  const handleTurn180 = contextSafe(() => {
    const nextBack = !isBackSide;
    setIsBackSide(nextBack);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const proxy = {
      flip: flipOffsetRef.current,
      dragY: dragOffsetRef.current.y,
      dragX: dragOffsetRef.current.x,
    };

    const targetFlip = nextBack ? Math.PI : 0;

    gsap.to(proxy, {
      flip: targetFlip,
      dragY: -0.18,
      dragX: 0.06,
      duration: prefersReduced ? 0.15 : 0.75,
      ease: "power3.out",
      overwrite: true,
      onUpdate: () => {
        flipOffsetRef.current = proxy.flip;
        dragOffsetRef.current.y = proxy.dragY;
        dragOffsetRef.current.x = proxy.dragX;
      },
    });
  });

  if (webglFailed) {
    return (
      <div
        ref={containerRef}
        className="min-h-[340px] sm:min-h-[380px] w-full flex items-center justify-center p-8 bg-[#071A2D] border border-[#D4AF37]/30 rounded-2xl shadow-md"
      >
        <Image
          src="/escudo-logo.webp"
          alt="Logomarca oficial da ASSEC"
          width={500}
          height={279}
          className="w-full max-w-[300px] h-auto object-contain"
          priority
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="min-h-[340px] sm:min-h-[380px] h-[340px] sm:h-[380px] w-full relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#071A2D] via-[#0E2B47] to-[#051322] border border-[#D4AF37]/30 shadow-md select-none"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(212,175,55,0.14),transparent_65%)]"
      />

      <div className="pointer-events-none absolute top-3.5 left-4 right-4 z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#071A2D]/80 border border-white/15 text-[11px] font-semibold text-gray-200 backdrop-blur-sm">
          <Shield className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>Brasão 3D Oficial</span>
        </span>
        <span className="px-2.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[10px] font-bold uppercase tracking-wider text-[#F0C75E]">
          {isBackSide ? "Verso • Fortitudine" : "Frente"}
        </span>
      </div>

      <div
        ref={canvasHostRef}
        className="w-full h-full relative z-0"
        aria-label="Escudo oficial da ASSEC em 3D interativo"
      />

      <div className="absolute bottom-3.5 left-4 right-4 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <span className="hidden sm:inline-block text-[11px] text-gray-300/85 bg-[#071A2D]/70 px-3 py-1.5 rounded-full border border-white/10 backdrop-blur-sm">
          Arraste para girar
        </span>

        <button
          type="button"
          onClick={handleTurn180}
          className="pointer-events-auto ml-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#071A2D]/90 hover:bg-[#0E2B47] border border-[#D4AF37]/50 text-xs font-semibold text-white shadow-lg backdrop-blur-sm transition-[background-color,border-color,transform] duration-150 ease-out-strong active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
          aria-label={`Girar escudo da ASSEC 180 graus para ver ${isBackSide ? "a frente" : "o verso"}`}
        >
          <RotateCw className="h-3.5 w-3.5 text-[#D4AF37]" />
          <span>Girar 180°</span>
        </button>
      </div>
    </div>
  );
}
