"use client";

import { useEffect, useRef } from "react";

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  r: number;
  life: number;
  cr: number; cg: number; cb: number;
}

const CYAN = [0, 212, 208] as const;

export function AmbientParticles({
  count   = 55,
  opacity = 0.55,
}: {
  count?:   number;
  color?:   string;
  opacity?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;

    let W = 0, H = 0;
    const particles: Particle[] = [];

    function mkParticle(): Particle {
      return {
        x:  Math.random() * W,
        y:  Math.random() * H,
        vx: (Math.random() - 0.5) * 0.30,
        vy: (Math.random() - 0.5) * 0.30,
        r:  0.8 + Math.random() * 1.4,
        life: 0.10 + Math.random() * 0.28,
        cr: CYAN[0], cg: CYAN[1], cb: CYAN[2],
      };
    }

    function init() {
      W = canvas!.width  = window.innerWidth;
      H = canvas!.height = window.innerHeight;
      particles.forEach(p => { p.x = Math.random() * W; p.y = Math.random() * H; });
      while (particles.length < count) particles.push(mkParticle());
    }

    window.addEventListener("resize", init);
    init();

    const mouse = { x: -9999, y: -9999 };
    const onMove  = (e: MouseEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };
    const onLeave = ()              => { mouse.x = -9999; mouse.y = -9999; };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseleave", onLeave);

    let raf: number;

    function frame() {
      raf = requestAnimationFrame(frame);

      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Mouse repulsion
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 12000 && d2 > 0) {
          const d = Math.sqrt(d2);
          const f = (110 - d) / 110 * 0.055;
          p.vx += (dx / d) * f;
          p.vy += (dy / d) * f;
        }

        p.vx *= 0.974; p.vy *= 0.974;
        p.x = ((p.x + p.vx) + W) % W;
        p.y = ((p.y + p.vy) + H) % H;

        const alpha = p.life * 1.7 * opacity;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.cr},${p.cg},${p.cb},${Math.min(1, alpha * 1.8)})`;
        ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";

      // Connecting lines
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 16000) {
            const a = (1 - Math.sqrt(d2) / 126) * 0.07 * opacity;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(${CYAN[0]},${CYAN[1]},${CYAN[2]},${a})`;
            ctx.lineWidth   = 0.5;
            ctx.stroke();
          }
        }
      }

      while (particles.length < count) particles.push(mkParticle());
    }

    requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", init);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseleave", onLeave);
    };
  }, [count, opacity]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="fixed inset-0 pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
}
