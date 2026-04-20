"use client";

import { useEffect, useRef } from "react";

interface Ripple {
  x: number;
  y: number;
  t: number; // birth time (ms)
}

/**
 * Canvas 2D dot grid at 2% opacity.
 * Mouse move spawns a radial ripple that lifts nearby dots upward.
 *
 * Applies: antigravity-design-expert (weightless depth layer),
 *          3d-web-experience (lightweight 2D canvas fallback)
 */
export function DotGrid() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const GAP = 28; // px between dots
    const DOT_R = 1.2; // dot base radius
    const RIPPLE_RADIUS = 90; // px influence radius
    const RIPPLE_LIFT = 5; // max upward shift in px
    const RIPPLE_DURATION = 900; // ms for ripple to die

    let width = 0;
    let height = 0;
    const ripples: Ripple[] = [];
    let frameId: number;

    function resize() {
      width = canvas!.offsetWidth;
      height = canvas!.offsetHeight;
      canvas!.width = width * window.devicePixelRatio;
      canvas!.height = height * window.devicePixelRatio;
      ctx!.scale(window.devicePixelRatio, window.devicePixelRatio);
    }

    function onMouseMove(e: MouseEvent) {
      const rect = canvas!.getBoundingClientRect();
      ripples.push({ x: e.clientX - rect.left, y: e.clientY - rect.top, t: performance.now() });
      // Cap ripple list
      if (ripples.length > 12) ripples.shift();
    }

    function draw() {
      frameId = requestAnimationFrame(draw);
      ctx!.clearRect(0, 0, width, height);

      const now = performance.now();

      const cols = Math.ceil(width / GAP) + 1;
      const rows = Math.ceil(height / GAP) + 1;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const bx = c * GAP;
          const by = r * GAP;

          let liftY = 0;
          let alpha = 0.08; // base 2% ish opacity (canvas composites)

          for (const rpl of ripples) {
            const age = now - rpl.t;
            if (age > RIPPLE_DURATION) continue;
            const progress = age / RIPPLE_DURATION; // 0 → 1
            const dx = bx - rpl.x;
            const dy = by - rpl.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < RIPPLE_RADIUS) {
              const proximity = 1 - dist / RIPPLE_RADIUS;
              const fade = 1 - progress;
              liftY -= RIPPLE_LIFT * proximity * fade;
              alpha = Math.min(0.3, alpha + 0.15 * proximity * fade);
            }
          }

          ctx!.beginPath();
          ctx!.arc(bx, by + liftY, DOT_R, 0, Math.PI * 2);
          ctx!.fillStyle = `rgba(0, 212, 208, ${alpha})`;
          ctx!.fill();
        }
      }

      // Prune dead ripples
      const cutoff = now - RIPPLE_DURATION;
      let i = 0;
      while (i < ripples.length && ripples[i].t < cutoff) i++;
      if (i > 0) ripples.splice(0, i);
    }

    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("mousemove", onMouseMove);
    draw();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("mousemove", onMouseMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden
      style={{ opacity: 0.5 }}
    />
  );
}
