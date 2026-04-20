"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

type DetectionMode = "people" | "products" | "security";

interface Detection {
  id: number;
  x: number; y: number; w: number; h: number;
  label: string;
  confidence: number;
  color: string;
  vx: number; vy: number;
  life: number; maxLife: number;
}

const MODE_DEFS: Record<DetectionMode, { labels: string[]; color: string; title: string; desc: string }> = {
  people: {
    labels: ["Person", "Customer", "Employee", "Staff", "Visitor"],
    color: "#00d4d0",
    title: "People Counter",
    desc: "Count visitors, track occupancy, measure dwell time",
  },
  products: {
    labels: ["✓ Pass", "✗ Defect", "Label Error", "✓ Pass", "✓ Pass", "Size Error"],
    color: "#34d399",
    title: "Quality Control",
    desc: "Detect defects, label mismatches, sizing errors on production line",
  },
  security: {
    labels: ["Unknown Person", "Authorized", "Package", "Vehicle", "Suspicious Activity"],
    color: "#f59e0b",
    title: "Security Monitor",
    desc: "Detect intrusions, identify authorized personnel, flag anomalies",
  },
};

let idCounter = 0;

export function ObjectDetectionDemo() {
  const canvasRef   = useRef<HTMLCanvasElement>(null);
  const detections  = useRef<Detection[]>([]);
  const frameRef    = useRef<number>(0);
  const spawnTimer  = useRef<number>(0);
  const [mode, setMode] = useState<DetectionMode>("people");
  const modeRef = useRef(mode);
  const [counts, setCounts] = useState({ total: 0, active: 0 });
  const totalRef = useRef(0);

  useEffect(() => { modeRef.current = mode; detections.current = []; totalRef.current = 0; setCounts({ total: 0, active: 0 }); }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    function resize() {
      if (!canvas) return;
      canvas.width  = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    function spawnDetection() {
      if (!canvas) return;
      const def = MODE_DEFS[modeRef.current];
      const label = def.labels[Math.floor(Math.random() * def.labels.length)];
      const w = 60 + Math.random() * 80;
      const h = 70 + Math.random() * 70;
      const isDefect = label.includes("✗") || label.includes("Error") || label.includes("Suspicious") || label.includes("Unknown");
      const color = isDefect ? "#ef4444" : def.color;
      detections.current.push({
        id: idCounter++,
        x: Math.random() * (canvas.width - w - 20) + 10,
        y: Math.random() * (canvas.height - h - 20) + 10,
        w, h,
        label,
        confidence: isDefect ? 0.72 + Math.random() * 0.15 : 0.88 + Math.random() * 0.10,
        color,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.3,
        life: 0,
        maxLife: 120 + Math.random() * 180,
      });
      totalRef.current += 1;
    }

    function drawGrid() {
      if (!canvas || !ctx) return;
      ctx.strokeStyle = "rgba(255,255,255,0.03)";
      ctx.lineWidth = 1;
      const gap = 32;
      for (let x = 0; x < canvas.width; x += gap) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += gap) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
      }
      // Scanline
      const scanY = ((Date.now() / 12) % canvas.height);
      const grad = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 4);
      grad.addColorStop(0, "rgba(0,212,208,0)");
      grad.addColorStop(1, "rgba(0,212,208,0.04)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, scanY - 40, canvas.width, 44);
    }

    function drawCornerBracket(x: number, y: number, size: number, color: string, alpha: number) {
      if (!ctx) return;
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + size, y); ctx.lineTo(x, y); ctx.lineTo(x, y + size);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function animate(ts: number) {
      frameRef.current = requestAnimationFrame(animate);
      if (!canvas || !ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background
      ctx.fillStyle = "#0a0a0f";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      drawGrid();

      // Spawn new detections
      spawnTimer.current += 1;
      if (spawnTimer.current > 55 && detections.current.length < 6) {
        spawnTimer.current = 0;
        spawnDetection();
      }

      // Draw + update detections
      const alive: Detection[] = [];
      for (const det of detections.current) {
        det.life += 1;
        if (det.life >= det.maxLife) continue;

        det.x += det.vx;
        det.y += det.vy;
        if (canvas) {
          if (det.x < 0 || det.x + det.w > canvas.width)  det.vx *= -1;
          if (det.y < 0 || det.y + det.h > canvas.height) det.vy *= -1;
        }

        const fade   = det.life < 20 ? det.life / 20 : det.life > det.maxLife - 20 ? (det.maxLife - det.life) / 20 : 1;
        const pulse  = 0.7 + Math.sin(ts / 300 + det.id) * 0.3;

        // Box fill
        ctx.globalAlpha = fade * 0.07;
        ctx.fillStyle = det.color;
        ctx.fillRect(det.x, det.y, det.w, det.h);
        ctx.globalAlpha = 1;

        // Box border (dashed)
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = det.color;
        ctx.globalAlpha = fade * pulse;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(det.x, det.y, det.w, det.h);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Corner brackets
        const bs = 12;
        drawCornerBracket(det.x,           det.y,           bs, det.color, fade);
        drawCornerBracket(det.x + det.w - bs, det.y,        bs, det.color, fade);
        drawCornerBracket(det.x,           det.y + det.h - bs, bs, det.color, fade);
        drawCornerBracket(det.x + det.w - bs, det.y + det.h - bs, bs, det.color, fade);

        // Label pill
        const lw = ctx.measureText(det.label).width + 12;
        const lh = 16;
        const lx = det.x;
        const ly = det.y - lh - 2;
        ctx.globalAlpha = fade * 0.92;
        ctx.fillStyle = det.color;
        ctx.fillRect(lx, ly, lw, lh);
        ctx.fillStyle = "#050508";
        ctx.font = "bold 9px 'JetBrains Mono', monospace";
        ctx.fillText(det.label, lx + 6, ly + 11);

        // Confidence
        ctx.globalAlpha = fade * 0.7;
        ctx.fillStyle = det.color;
        ctx.font = "8px 'JetBrains Mono', monospace";
        ctx.fillText(`${Math.round(det.confidence * 100)}%`, det.x + det.w - 28, det.y + det.h + 10);
        ctx.globalAlpha = 1;

        alive.push(det);
      }

      detections.current = alive;
      setCounts({ total: totalRef.current, active: alive.length });

      // HUD overlay
      ctx.fillStyle = "rgba(0,212,208,0.6)";
      ctx.font = "9px 'JetBrains Mono', monospace";
      ctx.fillText("● REC  " + new Date().toLocaleTimeString(), 8, 16);
      ctx.fillStyle = "rgba(255,255,255,0.2)";
      ctx.fillText(`FPS: 60  RES: ${canvas.width}×${canvas.height}`, canvas.width - 130, 16);
    }

    frameRef.current = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="flex flex-col gap-0 border border-bg-border bg-bg-card overflow-hidden">
      {/* Mode selector bar */}
      <div className="flex items-center gap-0 border-b border-bg-border">
        {(Object.keys(MODE_DEFS) as DetectionMode[]).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex-1 px-4 py-3 font-mono text-[9px] tracking-widest uppercase transition-colors duration-200 border-r border-bg-border last:border-r-0 ${
              mode === m
                ? "bg-bg-surface text-text-primary"
                : "text-text-muted hover:text-text-secondary"
            }`}
            style={mode === m ? { color: MODE_DEFS[m].color } : {}}
          >
            {MODE_DEFS[m].title}
          </button>
        ))}
      </div>

      {/* Canvas */}
      <div className="relative" style={{ height: 260 }}>
        <canvas ref={canvasRef} className="w-full h-full" />

        {/* Stats overlay */}
        <div className="absolute top-3 right-3 flex flex-col gap-1">
          <AnimatePresence>
            <motion.div
              key={counts.active}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 bg-bg-base/80 backdrop-blur-sm border border-bg-border px-3 py-1.5"
            >
              <span
                className="w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ background: MODE_DEFS[mode].color }}
              />
              <span className="font-mono text-[10px] text-text-primary tabular-nums">
                {counts.active} detected
              </span>
            </motion.div>
          </AnimatePresence>
          <div className="flex items-center gap-2 bg-bg-base/80 backdrop-blur-sm border border-bg-border px-3 py-1.5">
            <span className="font-mono text-[10px] text-text-muted tabular-nums">
              {counts.total} total
            </span>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-bg-border bg-bg-surface">
        <p className="font-mono text-[9px] text-text-muted tracking-widest">
          {MODE_DEFS[mode].desc}
        </p>
      </div>
    </div>
  );
}
