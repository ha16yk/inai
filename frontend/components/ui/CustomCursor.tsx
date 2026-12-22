"use client";

import { useEffect, useRef, useCallback } from "react";

/**
 * Lightweight custom cursor — pure DOM manipulation, no React re-renders.
 * Uses requestAnimationFrame for smooth 60fps tracking.
 * Skips on touch/coarse-pointer devices.
 */
export function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);

  const animate = useCallback(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const dot = dotRef.current!;
    const ring = ringRef.current!;
    if (!dot || !ring) return;

    let mx = -200, my = -200;
    let dx = -200, dy = -200;
    let rx = -200, ry = -200;
    let currentMode = "default";
    let visible = false;
    let raf = 0;

    function tick() {
      dx += (mx - dx) * 0.35;
      dy += (my - dy) * 0.35;
      rx += (mx - rx) * 0.15;
      ry += (my - ry) * 0.15;

      if (dot) dot.style.transform = `translate(${dx - 3}px, ${dy - 3}px)`;
      if (ring) ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%, -50%)`;

      raf = requestAnimationFrame(tick);
    }

    function onMove(e: MouseEvent) {
      mx = e.clientX;
      my = e.clientY;

      if (!visible) {
        visible = true;
        dot.style.opacity = "1";
        ring.style.opacity = "1";
      }

      const el = e.target as HTMLElement;
      let mode = "default";
      if (el.closest("[data-cursor='view']")) mode = "view";
      else if (el.closest("button, a, [role='button'], input, textarea, select, label")) mode = "pointer";

      if (mode !== currentMode) {
        currentMode = mode;
        if (mode === "view") {
          dot.style.width = "80px";
          dot.style.height = "80px";
          dot.style.background = "rgba(0,212,208,1)";
          ring.style.width = "80px";
          ring.style.height = "80px";
          ring.style.borderColor = "rgba(0,212,208,0.7)";
          dot.textContent = "VIEW";
          dot.classList.add("cursor-view");
        } else {
          dot.style.width = "6px";
          dot.style.height = "6px";
          dot.style.background = "rgba(0,212,208,0.9)";
          dot.textContent = "";
          dot.classList.remove("cursor-view");
          if (mode === "pointer") {
            ring.style.width = "28px";
            ring.style.height = "28px";
            ring.style.borderColor = "rgba(0,212,208,0.5)";
          } else {
            ring.style.width = "40px";
            ring.style.height = "40px";
            ring.style.borderColor = "rgba(255,255,255,0.2)";
          }
        }
      }
    }

    function onLeave() {
      visible = false;
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    }

    window.addEventListener("mousemove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      cancelAnimationFrame(raf);
      document.documentElement.style.cursor = "";
    };
  }, []);

  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    return animate();
  }, [animate]);

  return (
    <>
      <div
        ref={ringRef}
        aria-hidden
        className="pointer-events-none fixed z-[9998] rounded-full border"
        style={{
          width: 40, height: 40, opacity: 0, top: 0, left: 0,
          borderColor: "rgba(255,255,255,0.2)",
          transition: "width 0.2s, height 0.2s, border-color 0.2s",
          willChange: "transform",
        }}
      />
      <div
        ref={dotRef}
        aria-hidden
        className="pointer-events-none fixed z-[9999] rounded-full flex items-center justify-center font-mono text-[9px] font-bold tracking-[0.2em] text-bg-base select-none uppercase"
        style={{
          width: 6, height: 6, opacity: 0, top: 0, left: 0,
          background: "rgba(0,212,208,0.9)",
          transition: "width 0.15s, height 0.15s, background 0.15s",
          willChange: "transform",
        }}
      />
    </>
  );
}
