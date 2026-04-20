"use client";

import { useState, useRef, useEffect } from "react";

type NodeStatus = "idle" | "running" | "done" | "error";
type Schedule   = "manual" | "hourly" | "daily" | "weekly";

interface WfNode {
  id: string;
  type: "trigger" | "condition" | "action" | "transform" | "notify";
  label: string;
  detail: string;
  color: string;
  status: NodeStatus;
  duration?: number;
}

interface Template {
  id: string;
  name: string;
  icon: string;
  category: string;
  description: string;
  nodes: Omit<WfNode, "status" | "duration">[];
}

const TEMPLATES: Template[] = [
  {
    id: "lead",
    name: "Lead Qualification",
    icon: "⚡",
    category: "Sales",
    description: "Qualify, score and route leads to CRM in < 60s — zero manual input",
    nodes: [
      { id:"l1", type:"trigger",   label:"Form Submitted",     detail:"Lead fills contact form on website",     color:"#00d4d0" },
      { id:"l2", type:"action",    label:"Enrich Contact",     detail:"Pull LinkedIn, company size & revenue",  color:"#a855f7" },
      { id:"l3", type:"transform", label:"AI Score Lead",      detail:"Score 0–100 across 30+ signals",         color:"#f472b6" },
      { id:"l4", type:"condition", label:"Score ≥ 65?",        detail:"Hot → CRM deal, cold → nurture sequence",color:"#facc15" },
      { id:"l5", type:"action",    label:"Create CRM Deal",    detail:"Auto-create deal with score & context",  color:"#34d399" },
      { id:"l6", type:"notify",    label:"Alert Sales Rep",    detail:"Slack + email with full lead profile",   color:"#60a5fa" },
    ],
  },
  {
    id: "invoice",
    name: "Invoice Processing",
    icon: "◎",
    category: "Finance",
    description: "Extract, validate and post invoices — 99.2% accuracy, no manual entry",
    nodes: [
      { id:"i1", type:"trigger",   label:"Email Received",    detail:"Invoice email lands in shared inbox",    color:"#00d4d0" },
      { id:"i2", type:"action",    label:"AI Extract Data",   detail:"Vendor, amount, due date from any PDF",  color:"#a855f7" },
      { id:"i3", type:"transform", label:"Validate & Match",  detail:"Match PO number, check for duplicates",  color:"#f472b6" },
      { id:"i4", type:"condition", label:"Amount < $5,000?",  detail:"Auto-approve, else route for review",    color:"#facc15" },
      { id:"i5", type:"action",    label:"Post to ERP",       detail:"Create payable record in accounting",    color:"#34d399" },
      { id:"i6", type:"notify",    label:"Confirm to Vendor", detail:"Auto-send receipt confirmation email",   color:"#60a5fa" },
    ],
  },
  {
    id: "support",
    name: "Support Routing",
    icon: "◑",
    category: "Support",
    description: "Classify tickets by urgency and route to the right agent instantly",
    nodes: [
      { id:"s1", type:"trigger",   label:"Ticket Created",    detail:"New support request submitted",          color:"#00d4d0" },
      { id:"s2", type:"action",    label:"AI Classify",       detail:"Detect intent, sentiment & urgency",     color:"#a855f7" },
      { id:"s3", type:"transform", label:"Build Context",     detail:"Pull customer history & account tier",   color:"#f472b6" },
      { id:"s4", type:"condition", label:"Priority = High?",  detail:"Critical → senior agent, else queue",    color:"#facc15" },
      { id:"s5", type:"action",    label:"Assign Agent",      detail:"Route to agent with matching expertise", color:"#34d399" },
      { id:"s6", type:"notify",    label:"Customer Update",   detail:"Send ETA and ticket ID via email",       color:"#60a5fa" },
    ],
  },
  {
    id: "onboarding",
    name: "Client Onboarding",
    icon: "◈",
    category: "Operations",
    description: "From deal closed to kickoff call booked — fully automated in minutes",
    nodes: [
      { id:"o1", type:"trigger",   label:"Deal Closed Won",   detail:"CRM stage transitions to Won",           color:"#00d4d0" },
      { id:"o2", type:"action",    label:"Provision Workspace",detail:"Create project, assign team members",   color:"#a855f7" },
      { id:"o3", type:"action",    label:"Send Welcome Kit",  detail:"Email docs, portal login, next steps",   color:"#34d399" },
      { id:"o4", type:"action",    label:"Book Kickoff Call", detail:"Auto-schedule 30-min call in calendar",  color:"#f97316" },
      { id:"o5", type:"notify",    label:"Notify Account Mgr",detail:"Slack DM with client summary & tasks",  color:"#60a5fa" },
    ],
  },
];

const TYPE_META = {
  trigger:   { icon: "⚡", label: "Trigger"   },
  condition: { icon: "◇",  label: "Condition" },
  action:    { icon: "▶",  label: "Action"    },
  transform: { icon: "⟳",  label: "Transform" },
  notify:    { icon: "◎",  label: "Notify"    },
};

export function AutomationDemo() {
  const [tplIdx, setTplIdx]   = useState(0);
  const [nodes,  setNodes]    = useState<WfNode[]>(TEMPLATES[0].nodes.map(n => ({ ...n, status: "idle" })));
  const [running, setRunning] = useState(false);
  const [activeIdx, setActive] = useState(-1);
  const [log, setLog]         = useState<{ text: string; color: string; time: string }[]>([]);
  const [schedule, setSched]  = useState<Schedule>("manual");
  const [runs, setRuns]       = useState(142);
  const [history, setHistory] = useState<{ ok: boolean; ms: number }[]>([
    {ok:true,ms:1240},{ok:true,ms:980},{ok:true,ms:1410},{ok:false,ms:210},{ok:true,ms:1180},
    {ok:true,ms:1050},{ok:true,ms:870},{ok:false,ms:150},{ok:true,ms:1310},
  ]);
  const timerRef  = useRef<ReturnType<typeof setTimeout>>();
  const startRef  = useRef(0);
  const stepStart = useRef(0);

  const tpl = TEMPLATES[tplIdx];

  useEffect(() => {
    setNodes(tpl.nodes.map(n => ({ ...n, status: "idle" })));
    setActive(-1);
    setLog([]);
  }, [tplIdx]); // eslint-disable-line

  function run() {
    if (running) return;
    setRunning(true);
    setActive(-1);
    setLog([]);
    setNodes(tpl.nodes.map(n => ({ ...n, status: "idle" })));
    startRef.current = Date.now();
    let step = 0;

    const ts = () => new Date().toLocaleTimeString("en-US", { hour12: false });

    function next() {
      if (step >= tpl.nodes.length) {
        const ms = Date.now() - startRef.current;
        setRunning(false);
        setActive(-1);
        setRuns(c => c + 1);
        setHistory(h => [...h.slice(-11), { ok: true, ms }]);
        setLog(l => [{ text: `✓  Completed in ${ms}ms — 0 errors · 0 manual steps required`, color: "#34d399", time: ts() }, ...l]);
        return;
      }
      const node = tpl.nodes[step];
      stepStart.current = Date.now();
      setActive(step);
      setNodes(prev => prev.map((n, i) => ({
        ...n,
        status: i === step ? "running" : i < step ? "done" : "idle",
      })));
      setLog(l => [{
        text: `[${TYPE_META[node.type].label.toUpperCase()}]  ${node.label}  —  ${node.detail}`,
        color: node.color,
        time: ts(),
      }, ...l.slice(0, 14)]);
      const dur = 650 + Math.random() * 700;
      const s = step;
      step++;
      timerRef.current = setTimeout(() => {
        const elapsed = Date.now() - stepStart.current;
        setNodes(prev => prev.map((n, i) => i === s ? { ...n, status: "done", duration: elapsed } : n));
        timerRef.current = setTimeout(next, 100);
      }, dur);
    }
    timerRef.current = setTimeout(next, 150);
  }

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const avgMs      = history.length ? Math.round(history.reduce((a, r) => a + r.ms, 0) / history.length) : 0;
  const failCount  = history.filter(h => !h.ok).length;
  const successPct = Math.round(((runs - failCount) / runs) * 100);

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ minHeight: 540, fontFamily: "monospace" }}>

      {/* ── Window chrome ── */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-bg-border bg-bg-surface">
        <div className="flex items-center gap-3">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: "#ff5f57" }} />
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: "#febc2e" }} />
            <div className="w-2.5 h-2.5 rounded-full" style={{ background: "#28c840" }} />
          </div>
          <span className="text-[8px] text-text-muted tracking-widest uppercase">Workflow Orchestrator</span>
          <span className="text-[8px] text-text-muted">·</span>
          <span className="text-[8px] tracking-widest" style={{ color: "#00d4d0" }}>{tpl.category} / {tpl.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            {(["manual","hourly","daily","weekly"] as Schedule[]).map(s => (
              <button key={s} onClick={() => setSched(s)}
                className="px-2 py-0.5 text-[7px] tracking-widest uppercase border transition-colors"
                style={schedule === s
                  ? { borderColor: "#00d4d0", color: "#00d4d0", background: "#00d4d010" }
                  : { borderColor: "#1a1a2e", color: "#4b5563" }}>
                {s}
              </button>
            ))}
          </div>
          <button onClick={run} disabled={running}
            className="px-4 py-1.5 text-[8px] tracking-widest uppercase transition-all disabled:opacity-50 flex items-center gap-1.5"
            style={{
              background: running ? "transparent" : "#00d4d0",
              color: running ? "#00d4d0" : "#050508",
              border: "1px solid #00d4d0",
            }}>
            {running
              ? <><span className="w-1.5 h-1.5 rounded-full bg-cyan-primary animate-pulse" />Running</>
              : "▶  Execute"}
          </button>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Left sidebar — template list */}
        <div className="w-40 shrink-0 border-r border-bg-border flex flex-col bg-bg-surface">
          <div className="px-3 py-2 border-b border-bg-border">
            <span className="text-[7px] text-text-muted tracking-widest uppercase">Workflows</span>
          </div>
          {TEMPLATES.map((t, i) => (
            <button key={t.id} onClick={() => { if (!running) setTplIdx(i); }}
              className="flex flex-col gap-0.5 px-3 py-2.5 text-left transition-all border-l-2"
              style={tplIdx === i
                ? { borderLeftColor: "#00d4d0", background: "#00d4d008" }
                : { borderLeftColor: "transparent" }}>
              <div className="flex items-center gap-1.5">
                <span className="text-xs">{t.icon}</span>
                <span className="text-[8px] tracking-wide leading-tight"
                  style={{ color: tplIdx === i ? "#00d4d0" : "#9ca3af" }}>
                  {t.name}
                </span>
              </div>
              <span className="text-[7px] text-text-muted pl-4">{t.category}</span>
            </button>
          ))}

          {/* KPI panel */}
          <div className="mt-auto border-t border-bg-border px-3 py-3 flex flex-col gap-3">
            {[
              { label: "Total Runs",   value: runs,             color: "#60a5fa" },
              { label: "Success",      value: `${successPct}%`, color: "#34d399" },
              { label: "Avg Time",     value: `${avgMs}ms`,     color: "#facc15" },
            ].map(s => (
              <div key={s.label} className="flex flex-col gap-0.5">
                <span className="text-[6px] text-text-muted tracking-widest uppercase">{s.label}</span>
                <span className="text-sm font-black tabular-nums" style={{ color: s.color }}>{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Center — vertical pipeline */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-0"
          style={{
            backgroundImage: "radial-gradient(rgba(0,212,208,0.035) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}>

          <p className="text-[7px] text-text-muted tracking-widest uppercase mb-4">{tpl.description}</p>

          {nodes.map((node, i) => {
            const meta     = TYPE_META[node.type];
            const isActive = activeIdx === i;
            const isDone   = node.status === "done";
            return (
              <div key={node.id} className="flex flex-col">
                {/* Node card */}
                <div
                  className="flex items-start gap-3 px-4 py-3 border transition-all duration-300"
                  style={{
                    borderColor: isActive ? node.color : isDone ? `${node.color}45` : "#1a1a2e",
                    background:  isActive ? `${node.color}0c` : isDone ? `${node.color}05` : "transparent",
                    boxShadow:   isActive ? `0 0 18px ${node.color}18` : "none",
                  }}>

                  {/* Type badge */}
                  <div className="flex flex-col items-center gap-0.5 shrink-0 pt-0.5">
                    <div
                      className="w-7 h-7 flex items-center justify-center border text-xs shrink-0 transition-all"
                      style={{
                        borderColor: isActive ? node.color : isDone ? `${node.color}55` : "#1a1a2e",
                        background:  isActive ? `${node.color}18` : "transparent",
                        color:       isActive || isDone ? node.color : "#374151",
                      }}>
                      {isDone ? "✓" : isActive ? <span style={{ animation: "pulse 1s infinite" }}>{meta.icon}</span> : meta.icon}
                    </div>
                    <span className="text-[6px] tracking-widest uppercase" style={{ color: isDone || isActive ? `${node.color}80` : "#374151" }}>
                      {meta.label}
                    </span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="text-[11px] font-semibold leading-tight"
                        style={{ color: isActive || isDone ? node.color : "#d1d5db" }}>
                        {node.label}
                      </span>
                      <span className="text-[7px] shrink-0 tabular-nums"
                        style={{ color: isDone && node.duration ? "#6b7280" : isActive ? node.color : "transparent" }}>
                        {isDone && node.duration ? `${node.duration}ms` : isActive ? "processing..." : "—"}
                      </span>
                    </div>
                    <span className="text-[8px] text-text-muted leading-relaxed">{node.detail}</span>

                    {/* Running bar */}
                    {isActive && (
                      <div className="mt-2 h-0.5 bg-bg-border overflow-hidden">
                        <div className="h-full" style={{ background: node.color, animation: "fillBar 0.9s linear forwards" }} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Connector */}
                {i < nodes.length - 1 && (
                  <div className="flex flex-col items-start pl-[22px] h-5">
                    <div className="w-px flex-1 transition-all duration-400"
                      style={{ background: activeIdx > i ? node.color : "#1f2937" }} />
                    <span className="text-[8px] -ml-[3px] transition-colors duration-400"
                      style={{ color: activeIdx > i ? node.color : "#1f2937" }}>▼</span>
                  </div>
                )}
              </div>
            );
          })}

          {/* Run history chart */}
          <div className="mt-6 flex flex-col gap-2">
            <span className="text-[7px] text-text-muted tracking-widest uppercase">Run History</span>
            <div className="flex gap-1 items-end h-10">
              {history.map((r, i) => (
                <div
                  key={i}
                  className="flex-1 transition-all rounded-sm"
                  title={`${r.ms}ms — ${r.ok ? "OK" : "FAIL"}`}
                  style={{
                    height: `${Math.min(40, Math.max(4, (r.ms / 1500) * 40))}px`,
                    background: r.ok ? "#34d399" : "#ef4444",
                    opacity: 0.4 + (i / history.length) * 0.6,
                  }}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-[6px] text-text-muted tracking-widest">
              <span>older</span>
              <span>latest</span>
            </div>
          </div>
        </div>

        {/* Right — execution log */}
        <div className="w-56 shrink-0 border-l border-bg-border flex flex-col bg-bg-surface">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-bg-border">
            <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${running ? "animate-pulse" : ""}`}
              style={{ background: running ? "#00d4d0" : "#1f2937" }} />
            <span className="text-[7px] text-text-muted tracking-widest uppercase">Execution Log</span>
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-2">
            {log.length === 0 && (
              <span className="text-[8px] text-text-muted">Waiting for execution...</span>
            )}
            {log.map((e, i) => (
              <div key={i} className="flex flex-col gap-0.5 pb-2 border-b border-bg-border/40 last:border-0">
                <span className="text-[6px] text-text-muted tabular-nums">{e.time}</span>
                <span className="text-[8px] leading-relaxed break-words" style={{ color: e.color }}>{e.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes fillBar {
          from { width: 0% }
          to   { width: 100% }
        }
      `}</style>
    </div>
  );
}
