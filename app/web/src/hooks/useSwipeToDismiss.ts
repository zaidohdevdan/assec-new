"use client";

import * as React from "react";

interface UseSwipeToDismissOptions {
  onClose: () => void;
  enabled?: boolean;
}

export function useSwipeToDismiss({ onClose, enabled = true }: UseSwipeToDismissOptions) {
  const sheetRef = React.useRef<HTMLDivElement>(null);
  const backdropRef = React.useRef<HTMLDivElement>(null);

  const activePointerIdRef = React.useRef<number | null>(null);
  const startYRef = React.useRef(0);
  const startTimeRef = React.useRef(0);
  const draggingRef = React.useRef(false);
  const currentDyRef = React.useRef(0);
  const closingTimeoutRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (closingTimeoutRef.current !== null) {
        window.clearTimeout(closingTimeoutRef.current);
      }
    };
  }, []);

  const resetTransforms = React.useCallback((animated: boolean) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transition = animated
        ? "transform 320ms var(--ease-drawer, cubic-bezier(0.32, 0.72, 0, 1))"
        : "none";
      sheet.style.transform = "translateY(0px)";
    }
    if (backdrop) {
      backdrop.style.transition = animated ? "opacity 320ms ease" : "none";
      backdrop.style.opacity = "1";
    }
  }, []);

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled) return;
      // Somente botão principal ou toque; proteção multi-touch
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (activePointerIdRef.current !== null) return;

      // Ignora gestos iniciados em controles interativos internos (ex.: botão/link)
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest("button, a, input, select, textarea")) return;

      const sheet = sheetRef.current;
      if (!sheet || sheet.scrollTop > 0) return;

      activePointerIdRef.current = e.pointerId;
      startYRef.current = e.clientY;
      startTimeRef.current = performance.now();
      draggingRef.current = false;
      currentDyRef.current = 0;
    },
    [enabled]
  );

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!enabled || activePointerIdRef.current !== e.pointerId) return;
      const sheet = sheetRef.current;
      if (!sheet) return;

      const rawDy = e.clientY - startYRef.current;

      // Se o conteúdo está rolado, não intercepta scroll normal
      if (!draggingRef.current && sheet.scrollTop > 0) {
        activePointerIdRef.current = null;
        return;
      }

      // Histerese de 10px antes de iniciar arraste para fechar
      if (!draggingRef.current) {
        if (Math.abs(rawDy) < 10) return;
        // Só captura para fechar quando puxando para baixo
        if (rawDy <= 0) {
          activePointerIdRef.current = null;
          return;
        }
        draggingRef.current = true;
        try {
          sheet.setPointerCapture(e.pointerId);
        } catch {
          // ignore if unsupported
        }
      }

      // Damping / rubber-band se usuário puxar acima do topo
      const dy = rawDy < 0 ? rawDy * 0.25 : rawDy;
      currentDyRef.current = dy;

      sheet.style.transition = "none";
      sheet.style.transform = `translateY(${dy}px)`;

      if (backdropRef.current) {
        const progress = Math.min(1, Math.max(0, dy / 320));
        backdropRef.current.style.transition = "none";
        backdropRef.current.style.opacity = String(1 - progress * 0.65);
      }
    },
    [enabled]
  );

  const finishDrag = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      const sheet = sheetRef.current;
      const backdrop = backdropRef.current;

      try {
        if (sheet && sheet.hasPointerCapture(e.pointerId)) {
          sheet.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }

      activePointerIdRef.current = null;
      if (!draggingRef.current) return;
      draggingRef.current = false;

      const dy = currentDyRef.current;
      const elapsedMs = Math.max(1, performance.now() - startTimeRef.current);
      const velocity = dy / elapsedMs;

      if (dy >= 110 || (dy >= 35 && velocity > 0.35)) {
        if (sheet) {
          sheet.style.transition =
            "transform 280ms var(--ease-drawer, cubic-bezier(0.32, 0.72, 0, 1)), opacity 240ms ease";
          sheet.style.transform = "translateY(100%)";
          sheet.style.opacity = "0";
        }
        if (backdrop) {
          backdrop.style.transition = "opacity 260ms ease";
          backdrop.style.opacity = "0";
        }
        closingTimeoutRef.current = window.setTimeout(() => {
          onClose();
        }, 250);
      } else {
        resetTransforms(true);
      }
    },
    [onClose, resetTransforms]
  );

  return {
    sheetRef,
    backdropRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
