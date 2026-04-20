"use client";

import { useRef, useState } from "react";

export function Card3D({
  children,
  accent,
  className,
  maxTilt = 14,
}: {
  children: React.ReactNode;
  accent: string;
  className?: string;
  maxTilt?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  function onMove(e: React.MouseEvent) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top)  / r.height;
    setTilt({ rx: -(y - 0.5) * maxTilt, ry: (x - 0.5) * maxTilt, gx: x * 100, gy: y * 100, active: true });
  }

  function onLeave() {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  }

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={className}
      style={{
        position:        "relative",
        transform:       `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.active ? 1.018 : 1})`,
        transition:      tilt.active ? "transform 0.06s linear" : "transform 0.5s cubic-bezier(0.23,1,0.32,1)",
        transformStyle:  "preserve-3d",
        willChange:      "transform",
        zIndex:          tilt.active ? 2 : 0,
      }}
    >
      {children}
      <div
        aria-hidden
        style={{
          position:       "absolute",
          inset:          0,
          background:     `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, ${accent}28, transparent 55%)`,
          opacity:        tilt.active ? 1 : 0,
          transition:     "opacity 0.25s ease",
          pointerEvents:  "none",
          zIndex:         3,
        }}
      />
    </div>
  );
}
