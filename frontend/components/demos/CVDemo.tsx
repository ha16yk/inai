"use client";

import { useEffect, useRef, useState } from "react";
import * as faceapi from "@vladmandic/face-api";

type Status  = "idle" | "loading" | "ready" | "running" | "error" | "no-camera";
type Emotion = "happy" | "surprised" | "neutral" | "sad" | "angry" | "fearful" | "disgusted";

const EMOTION_META: Record<Emotion, { label: string; color: string; icon: string }> = {
  happy:     { label: "Happy",     color: "#34d399", icon: "◉" },
  surprised: { label: "Surprised", color: "#60a5fa", icon: "◎" },
  neutral:   { label: "Neutral",   color: "#9ca3af", icon: "◌" },
  sad:       { label: "Sad",       color: "#818cf8", icon: "◑" },
  angry:     { label: "Angry",     color: "#ef4444", icon: "◈" },
  fearful:   { label: "Fearful",   color: "#f97316", icon: "◐" },
  disgusted: { label: "Disgusted", color: "#a855f7", icon: "◇" },
};
const EMOTIONS = Object.keys(EMOTION_META) as Emotion[];

export function CVDemo() {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef    = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);

  const [status,    setStatus]    = useState<Status>("idle");
  const [fps,       setFps]       = useState(0);
  const [emotions,  setEmotions]  = useState<Record<Emotion, number> | null>(null);
  const [dominant,  setDominant]  = useState<Emotion | null>(null);
  const [age,       setAge]       = useState<number | null>(null);
  const [gender,    setGender]    = useState<string | null>(null);
  const [genderPct, setGenderPct] = useState(0);
  const [faceCount, setFaceCount] = useState(0);
  const [modelsLoaded, setModelsLoaded] = useState<string[]>([]);

  const fpsRef  = useRef({ frames: 0, last: performance.now() });
  const scanRef = useRef({ start: -1 });

  /* ── Load models ── */
  useEffect(() => {
    setStatus("loading");
    const base = "/face-models";
    const steps = [
      { name: "Face Detection",  fn: () => faceapi.nets.tinyFaceDetector.loadFromUri(base) },
      { name: "Face Mesh",       fn: () => faceapi.nets.faceLandmark68TinyNet.loadFromUri(base) },
      { name: "Expressions",     fn: () => faceapi.nets.faceExpressionNet.loadFromUri(base) },
      { name: "Age & Gender",    fn: () => faceapi.nets.ageGenderNet.loadFromUri(base) },
    ];
    (async () => {
      try {
        for (const step of steps) {
          await step.fn();
          setModelsLoaded(prev => [...prev, step.name]);
        }
        setStatus("ready");
      } catch {
        setStatus("error");
      }
    })();
  }, []);

  function stopCamera() {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus("ready");
    setFps(0);
    setEmotions(null);
    setDominant(null);
    setAge(null);
    setGender(null);
    setFaceCount(0);
    scanRef.current.start = -1;
  }

  async function startCamera() {
    if (status !== "ready") return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      streamRef.current = stream;
      const v = videoRef.current!;
      v.srcObject = stream;
      await v.play();
      setStatus("running");
      runLoop();
    } catch {
      setStatus("no-camera");
    }
  }

  /* ── Draw face mesh (68 landmark points + group lines) ── */
  function drawMesh(ctx: CanvasRenderingContext2D, lm: faceapi.FaceLandmarks68, accent: string) {
    const pts = lm.positions;

    /* Group outlines */
    const groups = [lm.getJawOutline(), lm.getLeftEyeBrow(), lm.getRightEyeBrow(),
                    lm.getNose(), lm.getLeftEye(), lm.getRightEye(), lm.getMouth()];
    groups.forEach(g => {
      if (g.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(g[0].x, g[0].y);
      for (let i = 1; i < g.length; i++) ctx.lineTo(g[i].x, g[i].y);
      if (g === lm.getLeftEye() || g === lm.getRightEye() || g === lm.getMouth()) ctx.closePath();
      ctx.strokeStyle = `${accent}55`;
      ctx.lineWidth   = 0.9;
      ctx.stroke();
    });

    /* Short cross-connections for mesh look */
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        if (dx * dx + dy * dy < 28 * 28) {
          ctx.beginPath();
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
          ctx.strokeStyle = `${accent}1a`;
          ctx.lineWidth   = 0.4;
          ctx.stroke();
        }
      }
    }

    /* Landmark dots */
    const keyIdx = new Set([0, 8, 16, 27, 30, 33, 36, 39, 42, 45, 48, 54, 62, 66]);
    pts.forEach((p, i) => {
      const key = keyIdx.has(i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, key ? 2.2 : 1.0, 0, Math.PI * 2);
      ctx.fillStyle = key ? accent : `${accent}88`;
      ctx.fill();
    });
  }

  /* ── Main detection loop ── */
  function runLoop() {
    async function frame() {
      const video  = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(frame);
        return;
      }

      const W = video.offsetWidth  || video.videoWidth;
      const H = video.offsetHeight || video.videoHeight;
      faceapi.matchDimensions(canvas, { width: W, height: H });

      const raw = await faceapi
        .detectAllFaces(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.45 }))
        .withFaceLandmarks(true)
        .withFaceExpressions()
        .withAgeAndGender();

      const results = faceapi.resizeResults(raw, { width: W, height: H });
      const ctx     = canvas.getContext("2d")!;
      ctx.clearRect(0, 0, W, H);

      setFaceCount(results.length);

      /* Trigger scan animation on first face */
      if (results.length > 0 && scanRef.current.start < 0) {
        scanRef.current.start = performance.now();
      }
      if (results.length === 0) scanRef.current.start = -1;

      for (const r of results) {
        const box = r.detection.box;

        /* Face mesh */
        if (r.landmarks) drawMesh(ctx, r.landmarks, "#a855f7");

        /* Scan sweep */
        if (scanRef.current.start > 0) {
          const elapsed = performance.now() - scanRef.current.start;
          const prog    = Math.min(1, elapsed / 1400);
          if (prog < 1) {
            const scanY = box.y + prog * box.height;
            const grad  = ctx.createLinearGradient(0, scanY - 10, 0, scanY + 10);
            grad.addColorStop(0,   "transparent");
            grad.addColorStop(0.5, "#00d4d0bb");
            grad.addColorStop(1,   "transparent");
            ctx.fillStyle = grad;
            ctx.fillRect(box.x, scanY - 10, box.width, 20);
          }
        }

        /* Bounding box */
        ctx.strokeStyle = "#00d4d0";
        ctx.lineWidth   = 1.5;
        ctx.setLineDash([6, 3]);
        ctx.strokeRect(box.x, box.y, box.width, box.height);
        ctx.setLineDash([]);

        /* Corner brackets */
        const cs = 16;
        ctx.lineWidth   = 2.5;
        ctx.strokeStyle = "#00d4d0";
        for (const [ox, oy, dx, dy] of [
          [box.x,             box.y,              cs,  cs],
          [box.x + box.width, box.y,             -cs,  cs],
          [box.x,             box.y + box.height, cs, -cs],
          [box.x + box.width, box.y + box.height,-cs, -cs],
        ] as [number,number,number,number][]) {
          ctx.beginPath();
          ctx.moveTo(ox + dx, oy); ctx.lineTo(ox, oy); ctx.lineTo(ox, oy + dy);
          ctx.stroke();
        }

        /* Face ID chip */
        const conf = Math.round(r.detection.score * 100);
        ctx.fillStyle = "#00d4d0";
        ctx.fillRect(box.x, box.y - 22, 104, 20);
        ctx.fillStyle = "#050508";
        ctx.font      = "bold 10px monospace";
        ctx.fillText(`FACE ID  ${conf}%`, box.x + 6, box.y - 7);

        /* Expressions */
        if (r.expressions) {
          const ex = r.expressions as unknown as Record<string, number>;
          const mapped = Object.fromEntries(EMOTIONS.map(e => [e, ex[e] ?? 0])) as Record<Emotion, number>;
          setEmotions(mapped);
          const dom = (Object.entries(mapped) as [Emotion, number][]).sort((a, b) => b[1] - a[1])[0][0];
          setDominant(dom);
        }

        /* Age & gender */
        if ((r as { age?: number }).age !== undefined) setAge(Math.round((r as { age: number }).age));
        const rg = r as { gender?: string; genderProbability?: number };
        if (rg.gender) { setGender(rg.gender); setGenderPct(Math.round((rg.genderProbability ?? 0) * 100)); }
      }

      /* FPS */
      fpsRef.current.frames++;
      const now = performance.now();
      if (now - fpsRef.current.last >= 1000) {
        setFps(fpsRef.current.frames);
        fpsRef.current = { frames: 0, last: now };
      }

      rafRef.current = requestAnimationFrame(frame);
    }
    rafRef.current = requestAnimationFrame(frame);
  }

  useEffect(() => () => { stopCamera(); }, []); // eslint-disable-line

  const domMeta = dominant ? EMOTION_META[dominant] : null;

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ fontFamily: "monospace" }}>

      {/* ── Window chrome ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-bg-border bg-bg-surface">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: "#ff5f57" }} />
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: "#febc2e" }} />
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: "#28c840" }} />
          </div>
          <span className="text-[8px] text-text-muted tracking-widest uppercase">Biometric Analysis Station</span>
        </div>
        <div className="flex items-center gap-3">
          {status === "running" && (
            <span className="text-[7px] text-text-muted tabular-nums">{fps} fps</span>
          )}
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{
                background: status === "running" ? "#00d4d0" : status === "error" || status === "no-camera" ? "#ef4444" : "#374151",
                boxShadow:  status === "running" ? "0 0 6px #00d4d0" : "none",
              }} />
            <span className="text-[8px] text-text-muted tracking-widest uppercase">
              {status === "loading" ? "Initialising" : status === "ready" ? "System Ready" :
               status === "running" ? "Live Analysis" : status === "error" ? "Model Error" :
               status === "no-camera" ? "No Camera" : "Init"}
            </span>
          </div>
          {status === "ready" && (
            <button onClick={startCamera}
              className="px-4 py-1.5 text-[8px] tracking-widest uppercase hover:opacity-80 transition-opacity"
              style={{ background: "#00d4d0", color: "#050508" }}>
              Activate Camera
            </button>
          )}
          {status === "running" && (
            <button onClick={stopCamera}
              className="px-4 py-1.5 border border-bg-border text-text-muted text-[8px] tracking-widest uppercase hover:border-text-muted transition-colors">
              Stop
            </button>
          )}
        </div>
      </div>

      {/* ── Main area ── */}
      <div className="flex">

        {/* Camera feed */}
        <div className="relative flex-1 bg-[#050508] flex items-center justify-center" style={{ minHeight: 340 }}>
          <div className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: "linear-gradient(rgba(0,212,208,0.022) 1px,transparent 1px),linear-gradient(90deg,rgba(0,212,208,0.022) 1px,transparent 1px)",
              backgroundSize: "26px 26px",
            }} />

          {/* Idle states */}
          {status !== "running" && (
            <div className="relative z-10 flex flex-col items-center gap-5 py-12 px-6">

              {status === "loading" && (
                <div className="flex flex-col items-center gap-5">
                  <div className="relative w-24 h-24 flex items-center justify-center">
                    <div className="absolute inset-0 border border-dashed border-cyan-primary/20 rounded-full"
                      style={{ animation: "spin 4s linear infinite" }} />
                    <div className="absolute inset-3 border border-cyan-primary/30 rounded-full" />
                    <span className="text-cyan-primary text-xl">◎</span>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-[9px] text-text-muted tracking-widest">Loading neural networks</span>
                    <div className="flex flex-wrap gap-1 justify-center">
                      {["Face Detection", "Face Mesh (68pt)", "Expressions", "Age & Gender"].map((m, i) => (
                        <span key={m}
                          className="text-[7px] px-2 py-0.5 border tracking-widest"
                          style={{
                            borderColor: modelsLoaded.includes(m) ? "#00d4d060" : "#1a1a2e",
                            color: modelsLoaded.includes(m) ? "#00d4d0" : "#374151",
                            background: modelsLoaded.includes(m) ? "#00d4d008" : "transparent",
                          }}>
                          {modelsLoaded.includes(m) ? "✓ " : ""}{m}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {status === "ready" && (
                <div className="flex flex-col items-center gap-5">
                  {/* Stylised face outline */}
                  <div className="relative w-32 h-36 flex items-center justify-center">
                    {/* Corner brackets */}
                    <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-cyan-primary" />
                    <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-cyan-primary" />
                    <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-cyan-primary" />
                    <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-cyan-primary" />
                    <div className="flex flex-col items-center gap-3">
                      {/* Head */}
                      <div className="w-14 h-16 border border-dashed border-cyan-primary/30"
                        style={{ borderRadius: "50% 50% 45% 45%" }} />
                      {/* Eyes */}
                      <div className="flex gap-4 -mt-10">
                        <div className="w-4 h-2.5 border border-violet-500/50 rounded-full" />
                        <div className="w-4 h-2.5 border border-violet-500/50 rounded-full" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-center gap-1.5 text-center">
                    <span className="text-[10px] text-text-primary tracking-widest">4 Models Ready</span>
                    <span className="text-[8px] text-text-muted">Face · Mesh · Emotion · Age/Gender</span>
                    <span className="text-[7px] text-text-muted/50 mt-1">100% local — nothing is stored or transmitted</span>
                  </div>
                </div>
              )}

              {status === "no-camera" && (
                <div className="flex flex-col items-center gap-2">
                  <span className="text-[10px] text-red-400">Camera permission denied</span>
                  <span className="text-[8px] text-text-muted">Allow camera access in browser settings</span>
                </div>
              )}
              {status === "error" && (
                <span className="text-[10px] text-red-400">Failed to load AI models</span>
              )}
            </div>
          )}

          {/* Live video */}
          <div className="relative w-full" style={{ display: status === "running" ? "block" : "none" }}>
            <video ref={videoRef} muted playsInline
              style={{ width: "100%", display: "block", maxHeight: 380 }} />
            <canvas ref={canvasRef}
              style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none" }} />

            {/* Top-left overlay */}
            <div className="absolute top-2 left-2 flex flex-col gap-1.5 z-20">
              <div className="flex items-center gap-1.5 px-2 py-1"
                style={{ background: "#05050890", border: "1px solid #00d4d040" }}>
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-primary animate-pulse flex-shrink-0" />
                <span className="text-[7px] text-cyan-primary tracking-widest uppercase">
                  {faceCount === 0 ? "Scanning..." : `${faceCount} face${faceCount > 1 ? "s" : ""} detected`}
                </span>
              </div>
              {domMeta && dominant && (
                <div className="px-2.5 py-1.5 flex items-center gap-1.5"
                  style={{ background: `${domMeta.color}18`, border: `1px solid ${domMeta.color}55` }}>
                  <span className="text-base leading-none">{domMeta.icon}</span>
                  <div className="flex flex-col">
                    <span className="text-[8px] font-black tracking-widest uppercase" style={{ color: domMeta.color }}>
                      {domMeta.label}
                    </span>
                    {emotions && (
                      <span className="text-[7px]" style={{ color: `${domMeta.color}80` }}>
                        {Math.round(emotions[dominant] * 100)}% confidence
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Top-right: FPS + age */}
            <div className="absolute top-2 right-2 flex flex-col items-end gap-1 z-20">
              <span className="text-[7px] text-text-muted tabular-nums px-2 py-0.5"
                style={{ background: "#05050890" }}>{fps} fps</span>
              {age !== null && (
                <span className="text-[9px] font-black tabular-nums px-2 py-1"
                  style={{ background: "#a855f718", border: "1px solid #a855f750", color: "#a855f7" }}>
                  ~{age} yrs
                </span>
              )}
              {gender && (
                <span className="text-[8px] px-2 py-0.5 capitalize"
                  style={{ background: "#05050890", color: "#9ca3af" }}>
                  {gender} {genderPct}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right panel — emotion bars */}
        {status === "running" && (
          <div className="w-48 shrink-0 border-l border-bg-border bg-bg-surface flex flex-col">

            <div className="px-3 py-2 border-b border-bg-border">
              <span className="text-[7px] text-text-muted tracking-widest uppercase">Biometric Data</span>
            </div>

            {/* Subject stats */}
            <div className="px-3 py-3 border-b border-bg-border flex flex-col gap-1.5">
              {[
                { label: "Est. Age",  value: age !== null ? `${age} yrs` : "—",             color: "#a855f7" },
                { label: "Gender",    value: gender ? `${gender} (${genderPct}%)` : "—",   color: "#60a5fa" },
                { label: "Faces",     value: String(faceCount),                              color: "#00d4d0" },
                { label: "Landmarks", value: faceCount > 0 ? "68 pts" : "—",               color: "#a855f7" },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between">
                  <span className="text-[7px] text-text-muted">{row.label}</span>
                  <span className="text-[8px] font-semibold tabular-nums capitalize" style={{ color: row.color }}>{row.value}</span>
                </div>
              ))}
            </div>

            {/* Emotion bars */}
            <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-2">
              <span className="text-[7px] text-text-muted tracking-widest uppercase mb-0.5">Emotion Analysis</span>
              {EMOTIONS.map(em => {
                const meta = EMOTION_META[em];
                const val  = emotions?.[em] ?? 0;
                const pct  = Math.round(val * 100);
                const isDom = em === dominant;
                return (
                  <div key={em} className="flex flex-col gap-0.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[7px] flex items-center gap-1"
                        style={{ color: isDom ? meta.color : "#6b7280" }}>
                        {meta.icon} {meta.label}
                      </span>
                      <span className="text-[7px] tabular-nums"
                        style={{ color: isDom ? meta.color : "#374151" }}>
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "#1a1a2e" }}>
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{
                          width: `${pct}%`,
                          background: meta.color,
                          opacity: isDom ? 1 : 0.4,
                          boxShadow: isDom ? `0 0 6px ${meta.color}` : "none",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom info */}
            <div className="px-3 py-2 border-t border-bg-border">
              <p className="text-[6px] text-text-muted leading-relaxed">
                Face mesh · Emotion recognition · Age/gender estimation — all running live in your browser.
                Nothing leaves your device.
              </p>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
