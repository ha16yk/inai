"use client";

import { useState } from "react";

type Stage = 0 | 1 | 2 | 3;
type Tab   = "pipeline" | "contacts" | "score" | "forecast" | "activities";

interface Deal {
  id: string;
  company: string;
  contact: string;
  value: number;
  stage: Stage;
  tag: string;
  score: number;
}

interface Contact {
  id: string;
  name: string;
  company: string;
  email: string;
  role: string;
  status: "hot" | "warm" | "cold";
}

interface Activity {
  id: string;
  dealId: string;
  type: "call" | "email" | "meeting" | "note";
  text: string;
  timestamp: string;
}

const STAGES = [
  { label: "Prospect",  color: "#6b7280", prob: 0.10 },
  { label: "Qualified", color: "#60a5fa", prob: 0.30 },
  { label: "Proposal",  color: "#facc15", prob: 0.60 },
  { label: "Won",       color: "#00d4d0", prob: 1.00 },
] as const;

const STATUS_COLORS = { hot: "#00d4d0", warm: "#f59e0b", cold: "#6b7280" } as const;
const ACTIVITY_COLORS: Record<Activity["type"], string> = {
  call: "#60a5fa", email: "#a855f7", meeting: "#facc15", note: "#6b7280",
};
const ACTIVITY_ICONS: Record<Activity["type"], string> = {
  call: "☎", email: "✉", meeting: "◎", note: "✎",
};

const SEED_DEALS: Deal[] = [
  { id: "1", company: "Yerevan Retail Co.", contact: "Ani Hovhannisyan",   value: 850,  stage: 1, tag: "Retail",     score: 72 },
  { id: "2", company: "ArmLogistics LLC",  contact: "Davit Mkrtchyan",    value: 1200, stage: 2, tag: "Logistics",  score: 88 },
  { id: "3", company: "MedTech Armenia",   contact: "Nune Petrosyan",      value: 600,  stage: 0, tag: "Healthcare", score: 41 },
  { id: "4", company: "FinServ AM",        contact: "Karen Baghdasaryan",  value: 2100, stage: 3, tag: "Finance",    score: 95 },
  { id: "5", company: "TechHub Yerevan",   contact: "Mariam Sargsyan",     value: 450,  stage: 1, tag: "Tech",       score: 63 },
];

const SEED_CONTACTS: Contact[] = [
  { id: "c1", name: "Ani Hovhannisyan",   company: "Yerevan Retail",  email: "ani@retail.am",    role: "Decision Maker", status: "warm" },
  { id: "c2", name: "Davit Mkrtchyan",    company: "ArmLogistics",    email: "davit@armlog.am",  role: "Champion",       status: "hot"  },
  { id: "c3", name: "Nune Petrosyan",     company: "MedTech Armenia", email: "nune@medtech.am",  role: "Evaluator",      status: "cold" },
  { id: "c4", name: "Karen Baghdasaryan", company: "FinServ AM",      email: "karen@finserv.am", role: "CEO",            status: "hot"  },
  { id: "c5", name: "Mariam Sargsyan",    company: "TechHub Yerevan", email: "m.s@techhub.am",   role: "CTO",            status: "warm" },
];

const SEED_ACTIVITIES: Activity[] = [
  { id: "a1", dealId: "4", type: "meeting", text: "Contract review call — all terms agreed",    timestamp: "Mar 28, 14:00" },
  { id: "a2", dealId: "2", type: "email",   text: "Sent proposal deck with revised pricing",    timestamp: "Mar 27, 09:30" },
  { id: "a3", dealId: "1", type: "call",    text: "Discovery call — identified 3 pain points",  timestamp: "Mar 26, 11:00" },
  { id: "a4", dealId: "3", type: "note",    text: "Budget cycle starts Q2 — revisit in April",  timestamp: "Mar 25, 15:45" },
  { id: "a5", dealId: "5", type: "email",   text: "Intro email sent, waiting on reply",          timestamp: "Mar 25, 10:00" },
];

function scoreColor(s: number) {
  return s >= 80 ? "#00d4d0" : s >= 60 ? "#facc15" : "#ef4444";
}

export function CRMDemo() {
  const [tab, setTab]           = useState<Tab>("pipeline");
  const [deals, setDeals]       = useState<Deal[]>(SEED_DEALS);
  const [contacts, setContacts] = useState<Contact[]>(SEED_CONTACTS);
  const [activities, setActivities] = useState<Activity[]>(SEED_ACTIVITIES);
  const [showAddDeal, setShowAddDeal]         = useState(false);
  const [showAddContact, setShowAddContact]   = useState(false);
  const [showAddActivity, setShowAddActivity] = useState(false);
  const [newDeal, setNewDeal]       = useState({ company: "", contact: "", value: "", tag: "" });
  const [newContact, setNewContact] = useState({ name: "", company: "", email: "", status: "warm" as Contact["status"] });
  const [newActivity, setNewActivity] = useState({ dealId: "", type: "call" as Activity["type"], text: "" });
  const [log, setLog]           = useState<string[]>(["FinServ AM moved → Won", "ArmLogistics proposal sent"]);

  const wonValue      = deals.filter((d) => d.stage === 3).reduce((s, d) => s + d.value, 0);
  const pipelineValue = deals.filter((d) => d.stage < 3).reduce((s, d) => s + d.value, 0);
  const winRate       = deals.length ? Math.round((deals.filter((d) => d.stage === 3).length / deals.length) * 100) : 0;

  function advance(id: string) {
    const deal = deals.find((d) => d.id === id);
    if (!deal || deal.stage >= 3) return;
    const next = (deal.stage + 1) as Stage;
    setDeals((prev) => prev.map((d) => d.id === id ? { ...d, stage: next } : d));
    setLog((l) => [`${deal.company} → ${STAGES[next].label}`, ...l.slice(0, 4)]);
  }

  function regress(id: string) {
    const deal = deals.find((d) => d.id === id);
    if (!deal || deal.stage <= 0) return;
    const prev_stage = (deal.stage - 1) as Stage;
    setDeals((prev) => prev.map((d) => d.id === id ? { ...d, stage: prev_stage } : d));
  }

  function addDeal() {
    if (!newDeal.company || !newDeal.value) return;
    const d: Deal = {
      id: Date.now().toString(), company: newDeal.company, contact: newDeal.contact || "—",
      value: parseInt(newDeal.value) || 0, stage: 0, tag: newDeal.tag || "General",
      score: Math.floor(Math.random() * 40 + 30),
    };
    setDeals((prev) => [d, ...prev]);
    setLog((l) => [`New deal: ${d.company}`, ...l.slice(0, 4)]);
    setNewDeal({ company: "", contact: "", value: "", tag: "" });
    setShowAddDeal(false);
  }

  function addContact() {
    if (!newContact.name) return;
    const c: Contact = {
      id: `c-${Date.now()}`, name: newContact.name, company: newContact.company || "—",
      email: newContact.email || "—", role: "Contact", status: newContact.status,
    };
    setContacts((prev) => [c, ...prev]);
    setNewContact({ name: "", company: "", email: "", status: "warm" });
    setShowAddContact(false);
  }

  function followUp(dealId: string) {
    const deal = deals.find((d) => d.id === dealId);
    if (!deal) return;
    const act: Activity = {
      id: `a-${Date.now()}`, dealId, type: "call",
      text: `Follow-up call scheduled with ${deal.contact}`,
      timestamp: "Mar 30, Now",
    };
    setActivities((prev) => [act, ...prev]);
    setLog((l) => [`Follow-up: ${deal.company}`, ...l.slice(0, 4)]);
  }

  function addActivity() {
    if (!newActivity.dealId || !newActivity.text) return;
    const act: Activity = {
      id: `a-${Date.now()}`, dealId: newActivity.dealId, type: newActivity.type,
      text: newActivity.text, timestamp: "Mar 30, Now",
    };
    setActivities((prev) => [act, ...prev]);
    setNewActivity({ dealId: "", type: "call", text: "" });
    setShowAddActivity(false);
  }

  // Forecast: weighted pipeline by stage
  const stageWeighted = STAGES.map((s, si) => ({
    label: s.label,
    color: s.color,
    prob: s.prob,
    raw: deals.filter((d) => d.stage === si).reduce((sum, d) => sum + d.value, 0),
    weighted: deals.filter((d) => d.stage === si).reduce((sum, d) => sum + d.value * s.prob, 0),
  }));
  const totalWeighted = stageWeighted.reduce((s, x) => s + x.weighted, 0);
  const maxWeighted   = Math.max(...stageWeighted.map((s) => s.weighted), 1);

  const TAB_LABELS: Record<Tab, string> = {
    pipeline: "Pipeline", contacts: "Contacts", score: "Lead Score",
    forecast: "Forecast", activities: "Activities",
  };

  return (
    <div className="flex flex-col border border-bg-border bg-bg-card overflow-hidden" style={{ minHeight: 500 }}>
      {/* KPI bar */}
      <div className="grid grid-cols-3 border-b border-bg-border">
        {[
          { label: "Pipeline",    value: `${pipelineValue.toLocaleString()}K`, color: "#60a5fa" },
          { label: "Closed Won",  value: `${wonValue.toLocaleString()}K AMD`,  color: "#00d4d0" },
          { label: "Win Rate",    value: `${winRate}%`,                        color: "#34d399" },
        ].map(({ label, value, color }) => (
          <div key={label} className="flex flex-col gap-0.5 px-4 py-3 border-r border-bg-border last:border-r-0">
            <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">{label}</span>
            <span className="font-mono text-sm font-black tabular-nums" style={{ color }}>{value}</span>
          </div>
        ))}
      </div>

      {/* Tab bar */}
      <div className="flex border-b border-bg-border overflow-x-auto">
        {(Object.keys(TAB_LABELS) as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`shrink-0 px-3 py-2.5 font-mono text-[9px] tracking-widest uppercase transition-colors border-r border-bg-border last:border-r-0 ${
              tab === t ? "text-cyan-primary bg-bg-surface" : "text-text-muted hover:text-text-secondary"
            }`}>
            {TAB_LABELS[t]}
          </button>
        ))}
        {tab === "pipeline" && (
          <button onClick={() => setShowAddDeal(!showAddDeal)}
            className="shrink-0 px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors border-l border-bg-border">
            + Deal
          </button>
        )}
        {tab === "contacts" && (
          <button onClick={() => setShowAddContact(!showAddContact)}
            className="shrink-0 px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors border-l border-bg-border">
            + Contact
          </button>
        )}
        {tab === "activities" && (
          <button onClick={() => setShowAddActivity(!showAddActivity)}
            className="shrink-0 px-4 py-2.5 font-mono text-[9px] tracking-widest uppercase text-text-muted hover:text-cyan-primary transition-colors border-l border-bg-border">
            + Activity
          </button>
        )}
      </div>

      {/* Add deal form */}
      {showAddDeal && (
        <div className="border-b border-cyan-primary/20 bg-cyan-primary/5 px-4 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            {([["company","Company *"],["contact","Contact Name"],["value","Value (K AMD) *"],["tag","Industry"]] as [keyof typeof newDeal, string][]).map(([k, lbl]) => (
              <input key={k} placeholder={lbl} value={newDeal[k]}
                onChange={(e) => setNewDeal((p) => ({ ...p, [k]: e.target.value }))}
                className="bg-bg-card border border-bg-border px-3 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60 transition-colors"
              />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={addDeal} className="px-4 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors">Add</button>
            <button onClick={() => setShowAddDeal(false)} className="px-4 py-1.5 border border-bg-border text-text-muted font-mono text-[9px] tracking-widest uppercase hover:border-text-muted transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Add contact form */}
      {showAddContact && (
        <div className="border-b border-cyan-primary/20 bg-cyan-primary/5 px-4 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-4 gap-2">
            <input placeholder="Name *" value={newContact.name}
              onChange={(e) => setNewContact((p) => ({ ...p, name: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Company" value={newContact.company}
              onChange={(e) => setNewContact((p) => ({ ...p, company: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <input placeholder="Email" value={newContact.email}
              onChange={(e) => setNewContact((p) => ({ ...p, email: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
            <select value={newContact.status} onChange={(e) => setNewContact((p) => ({ ...p, status: e.target.value as Contact["status"] }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary outline-none focus:border-cyan-primary/60">
              <option value="hot">Hot</option>
              <option value="warm">Warm</option>
              <option value="cold">Cold</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button onClick={addContact} className="px-4 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors">Add</button>
            <button onClick={() => setShowAddContact(false)} className="px-4 py-1.5 border border-bg-border text-text-muted font-mono text-[9px] tracking-widest uppercase hover:border-text-muted transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Add activity form */}
      {showAddActivity && (
        <div className="border-b border-cyan-primary/20 bg-cyan-primary/5 px-4 py-4 flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <select value={newActivity.dealId} onChange={(e) => setNewActivity((p) => ({ ...p, dealId: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary outline-none focus:border-cyan-primary/60">
              <option value="">Select Deal *</option>
              {deals.map((d) => <option key={d.id} value={d.id}>{d.company}</option>)}
            </select>
            <select value={newActivity.type} onChange={(e) => setNewActivity((p) => ({ ...p, type: e.target.value as Activity["type"] }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary outline-none focus:border-cyan-primary/60">
              <option value="call">Call</option>
              <option value="email">Email</option>
              <option value="meeting">Meeting</option>
              <option value="note">Note</option>
            </select>
            <input placeholder="Activity description *" value={newActivity.text}
              onChange={(e) => setNewActivity((p) => ({ ...p, text: e.target.value }))}
              className="bg-bg-card border border-bg-border px-2.5 py-1.5 font-mono text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-cyan-primary/60"
            />
          </div>
          <div className="flex gap-2">
            <button onClick={addActivity} className="px-4 py-1.5 bg-cyan-primary text-bg-base font-mono text-[9px] tracking-widest uppercase hover:bg-cyan-primary/80 transition-colors">Log</button>
            <button onClick={() => setShowAddActivity(false)} className="px-4 py-1.5 border border-bg-border text-text-muted font-mono text-[9px] tracking-widest uppercase hover:border-text-muted transition-colors">Cancel</button>
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex flex-1 overflow-hidden" style={{ minHeight: 280 }}>
        {/* Pipeline */}
        {tab === "pipeline" && (
          <div className="flex flex-1 overflow-x-auto">
            <div className="flex min-w-[540px] w-full">
              {STAGES.map(({ label, color }, si) => {
                const stageDeals = deals.filter((d) => d.stage === si);
                return (
                  <div key={si} className="flex-1 flex flex-col border-r border-bg-border last:border-r-0">
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-bg-border/50">
                      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: color }} />
                      <span className="font-mono text-[9px] tracking-widest uppercase" style={{ color }}>{label}</span>
                      <span className="font-mono text-[9px] text-text-muted ml-auto">{stageDeals.length}</span>
                    </div>
                    <div className="flex flex-col gap-1.5 p-2 overflow-y-auto flex-1">
                      {stageDeals.map((deal) => (
                        <div key={deal.id} className="flex flex-col gap-1.5 p-2.5 bg-bg-surface border border-bg-border">
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-body text-[10px] text-text-primary leading-tight font-medium">{deal.company}</span>
                            <span className="font-mono text-[8px] shrink-0" style={{ color }}>{deal.value}K</span>
                          </div>
                          <span className="font-mono text-[8px] text-text-muted truncate">{deal.contact}</span>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-[7px] px-1 py-px" style={{ color, background: `${color}15` }}>{deal.tag}</span>
                              <span className="font-mono text-[7px] px-1 py-px font-bold" style={{ color: scoreColor(deal.score), background: `${scoreColor(deal.score)}15` }}>
                                {deal.score}
                              </span>
                            </div>
                            <div className="flex gap-1">
                              <button onClick={() => followUp(deal.id)}
                                className="font-mono text-[7px] px-1 py-px border border-cyan-primary/30 text-cyan-primary hover:bg-cyan-primary/10 transition-colors">
                                FU
                              </button>
                              {si > 0 && <button onClick={() => regress(deal.id)} className="font-mono text-[9px] text-text-muted hover:text-text-primary transition-colors px-1">←</button>}
                              {si < 3 && <button onClick={() => advance(deal.id)} className="font-mono text-[9px] hover:font-bold transition-all px-1" style={{ color }}>→</button>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            {/* Activity feed */}
            <div className="w-36 border-l border-bg-border flex flex-col shrink-0">
              <div className="px-3 py-2 border-b border-bg-border">
                <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Activity</span>
              </div>
              <div className="flex flex-col overflow-y-auto flex-1">
                {log.map((entry, i) => (
                  <div key={entry + i} className="px-3 py-2 border-b border-bg-border/30">
                    <p className="font-mono text-[8px] text-text-muted leading-relaxed">{entry}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Contacts */}
        {tab === "contacts" && (
          <div className="flex-1 overflow-auto">
            <table className="w-full">
              <thead><tr className="border-b border-bg-border">
                {["Name", "Company", "Role", "Status", "Email"].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 font-mono text-[9px] text-text-muted tracking-widest uppercase">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {contacts.map((c) => (
                  <tr key={c.id} className="border-b border-bg-border/40 hover:bg-bg-surface/50 transition-colors">
                    <td className="px-4 py-3 font-body text-xs text-text-primary">{c.name}</td>
                    <td className="px-4 py-3 font-mono text-[10px] text-text-muted">{c.company}</td>
                    <td className="px-4 py-3"><span className="font-mono text-[8px] px-1.5 py-0.5 border border-bg-border text-text-muted">{c.role}</span></td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1.5 font-mono text-[9px]">
                        <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_COLORS[c.status] }} />
                        <span style={{ color: STATUS_COLORS[c.status] }}>{c.status.toUpperCase()}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] text-text-muted">{c.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Lead Score */}
        {tab === "score" && (
          <div className="flex-1 p-4 flex flex-col gap-4 overflow-auto">
            {[...deals].sort((a, b) => b.score - a.score).map((d, i) => (
              <div key={d.id} className="flex items-center gap-3">
                <span className="font-mono text-[10px] text-text-muted w-4 shrink-0">{i + 1}</span>
                <div className="flex-1 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-xs text-text-primary">{d.company}</span>
                    <span className="font-mono text-xs font-black tabular-nums" style={{ color: scoreColor(d.score) }}>
                      {d.score}/100
                    </span>
                  </div>
                  <div className="h-1.5 bg-bg-surface rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${d.score}%`, background: scoreColor(d.score) }} />
                  </div>
                  <span className="font-mono text-[8px] text-text-muted">{STAGES[d.stage].label} · {d.tag}</span>
                </div>
              </div>
            ))}
            <p className="font-mono text-[9px] text-text-muted tracking-widest mt-1">AI scores based on engagement, fit & deal velocity</p>
          </div>
        )}

        {/* Forecast */}
        {tab === "forecast" && (
          <div className="flex-1 p-4 flex flex-col gap-4 overflow-auto">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">Weighted Pipeline Forecast</span>
              <span className="font-mono text-sm font-black" style={{ color: "#00d4d0" }}>${Math.round(totalWeighted).toLocaleString()}K</span>
            </div>
            <div className="flex flex-col gap-4 p-4 border border-bg-border bg-bg-surface">
              {stageWeighted.map((s) => (
                <div key={s.label} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
                      <span className="font-mono text-[9px] tracking-widest" style={{ color: s.color }}>{s.label}</span>
                      <span className="font-mono text-[8px] text-text-muted">({Math.round(s.prob * 100)}% prob)</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[9px] text-text-muted">Raw: ${s.raw}K</span>
                      <span className="font-mono text-[9px] font-bold" style={{ color: s.color }}>Weighted: ${Math.round(s.weighted)}K</span>
                    </div>
                  </div>
                  <div className="h-2 bg-bg-card rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{ width: `${(s.weighted / maxWeighted) * 100}%`, background: s.color }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Best Case",       value: `$${Math.round(deals.reduce((s, d) => s + d.value, 0)).toLocaleString()}K`,     color: "#34d399" },
                { label: "Weighted",        value: `$${Math.round(totalWeighted).toLocaleString()}K`,                               color: "#00d4d0" },
                { label: "Committed (Won)", value: `$${wonValue.toLocaleString()}K`,                                                 color: "#60a5fa" },
              ].map(({ label, value, color }) => (
                <div key={label} className="p-3 border border-bg-border bg-bg-surface flex flex-col gap-1">
                  <span className="font-mono text-[8px] text-text-muted tracking-widest uppercase">{label}</span>
                  <span className="font-mono text-sm font-black" style={{ color }}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Activities */}
        {tab === "activities" && (
          <div className="flex-1 overflow-auto">
            <div className="flex flex-col">
              {activities.map((act) => {
                const deal = deals.find((d) => d.id === act.dealId);
                const color = ACTIVITY_COLORS[act.type];
                return (
                  <div key={act.id} className="flex items-start gap-3 px-4 py-3 border-b border-bg-border/40 hover:bg-bg-surface/40 transition-colors">
                    <div className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-[10px]"
                      style={{ background: `${color}20`, color, border: `1px solid ${color}40` }}>
                      {ACTIVITY_ICONS[act.type]}
                    </div>
                    <div className="flex-1 flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[8px] tracking-widest uppercase" style={{ color }}>{act.type}</span>
                        <span className="font-mono text-[8px] text-text-muted">{act.timestamp}</span>
                      </div>
                      <span className="font-body text-xs text-text-primary">{act.text}</span>
                      {deal && (
                        <span className="font-mono text-[8px] text-text-muted">{deal.company} — {deal.contact}</span>
                      )}
                    </div>
                  </div>
                );
              })}
              {activities.length === 0 && (
                <div className="px-4 py-8 text-center font-mono text-[9px] text-text-muted">No activities logged yet</div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-2 border-t border-bg-border bg-bg-surface flex items-center justify-between">
        <p className="font-mono text-[9px] text-text-muted tracking-widest uppercase">
          {tab === "pipeline"   ? "CLICK → / ← TO MOVE DEALS · FOLLOW UP LOGS AUTOMATICALLY"
          : tab === "contacts"  ? "CONTACT DATABASE — LINKED TO PIPELINE"
          : tab === "score"     ? "AI LEAD SCORING — UPDATED IN REAL-TIME"
          : tab === "forecast"  ? "WEIGHTED REVENUE FORECAST BY STAGE PROBABILITY"
          :                       "CHRONOLOGICAL ACTIVITY LOG — CALLS, EMAILS, MEETINGS, NOTES"}
        </p>
      </div>
    </div>
  );
}
