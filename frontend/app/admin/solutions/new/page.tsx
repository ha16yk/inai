"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";

const CATEGORIES = ["crm", "ai_agents", "automations", "computer_vision", "erp", "analytics"] as const;
const TIERS      = ["starter", "growth", "enterprise"] as const;

interface AdminClient { id: string; full_name: string; company_name: string | null }
interface Developer   { id: string; full_name: string }

interface FormState {
  slug: string;
  category: string;
  title_en: string;
  title_am: string;
  title_ru: string;
  short_desc_en: string;
  long_desc_en: string;
  industries: string;
  complexity_rating: number;
  pricing_tier: string;
  pricing_from: string;
  roi_estimate: string;
  demo_type: string;
  is_featured: boolean;
  is_published: boolean;
}

interface AssignState {
  enabled: boolean;
  client_id: string;
  billing_cycle: "monthly" | "annual" | "one_time";
  price_amd: string;
  create_project: boolean;
  developer_id: string;
}

const INITIAL: FormState = {
  slug: "", category: "crm",
  title_en: "", title_am: "", title_ru: "",
  short_desc_en: "", long_desc_en: "",
  industries: "",
  complexity_rating: 3,
  pricing_tier: "starter", pricing_from: "",
  roi_estimate: "", demo_type: "",
  is_featured: false, is_published: false,
};

function slugify(str: string) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function NewSolutionPage() {
  const router = useRouter();
  const [form, setForm]     = useState<FormState>(INITIAL);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const [clients, setClients]       = useState<AdminClient[]>([]);
  const [developers, setDevelopers] = useState<Developer[]>([]);
  const [assign, setAssign]   = useState<AssignState>({
    enabled: false, client_id: "", billing_cycle: "monthly", price_amd: "", create_project: false, developer_id: "",
  });

  useEffect(() => {
    fetch("/api/admin/clients-list").then(r => r.json()).then((d: unknown) => {
      if (Array.isArray(d)) setClients(d as AdminClient[]);
    }).catch(() => {});
    fetch("/api/admin/developers").then(r => r.json()).then((d: unknown) => {
      if (Array.isArray(d)) setDevelopers(d as Developer[]);
    }).catch(() => {});
  }, []);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((p) => {
      if (key === "title_en" && !slugEdited) {
        return { ...p, title_en: value as string, slug: slugify(value as string) };
      }
      return { ...p, [key]: value };
    });
  }

  async function save(publish: boolean) {
    if (!form.title_en || !form.slug || !form.category) {
      setError("Title, slug, and category are required.");
      return;
    }
    if (!form.short_desc_en) {
      setError("Short description is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/solutions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          is_published: publish,
          industries: form.industries.split(",").map((s) => s.trim()).filter(Boolean),
          pricing_from: form.pricing_from ? Number(form.pricing_from) : null,
          complexity_rating: Number(form.complexity_rating),
        }),
      });
      if (!res.ok) {
        const body = await res.json() as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const solution = await res.json() as { id: string };

      // If client assignment requested, create it
      if (assign.enabled && assign.client_id && solution.id) {
        await fetch("/api/admin/solution-assignments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            solution_id:    solution.id,
            client_id:      assign.client_id,
            billing_cycle:  assign.billing_cycle,
            price_amd:      assign.price_amd ? Number(assign.price_amd) : 0,
            create_project: assign.create_project,
            developer_id:   assign.create_project ? assign.developer_id || null : null,
          }),
        });
      }

      router.push("/admin/solutions");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-3xl flex flex-col gap-8">
      {/* Header */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <BracketLabel variant="default">Admin / Solutions</BracketLabel>
          <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight mt-2">
            New Solution
          </h1>
        </div>
        <button
          onClick={() => router.back()}
          className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors self-start sm:self-auto min-h-[36px] px-2"
        >
          ← Back
        </button>
      </div>

      {error && (
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Core fields */}
      <Section label="Identity">
        <Row label="Title (EN)" required>
          <input
            value={form.title_en}
            onChange={(e) => set("title_en", e.target.value)}
            className={inputCls}
            placeholder="AI Sales Pipeline"
          />
        </Row>
        <Row label="Slug" required>
          <input
            value={form.slug}
            onChange={(e) => { setSlugEdited(true); set("slug", e.target.value); }}
            className={inputCls}
            placeholder="ai-sales-pipeline"
          />
        </Row>
        <Row label="Title (AM)">
          <input value={form.title_am} onChange={(e) => set("title_am", e.target.value)} className={inputCls} />
        </Row>
        <Row label="Title (RU)">
          <input value={form.title_ru} onChange={(e) => set("title_ru", e.target.value)} className={inputCls} />
        </Row>
      </Section>

      {/* Category & pricing */}
      <Section label="Category & Pricing">
        <Row label="Category" required>
          <select value={form.category} onChange={(e) => set("category", e.target.value)} className={inputCls}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Row>
        <Row label="Pricing Tier">
          <select value={form.pricing_tier} onChange={(e) => set("pricing_tier", e.target.value)} className={inputCls}>
            {TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Row>
        <Row label="Price from (AMD)">
          <input
            type="number"
            value={form.pricing_from}
            onChange={(e) => set("pricing_from", e.target.value)}
            className={inputCls}
            placeholder="600000"
          />
        </Row>
        <Row label="Complexity (1–5)">
          <input
            type="range" min={1} max={5} step={1}
            value={form.complexity_rating}
            onChange={(e) => set("complexity_rating", Number(e.target.value))}
            className="w-full accent-cyan-500"
          />
          <span className="font-mono text-xs text-cyan-primary ml-2">{form.complexity_rating}</span>
        </Row>
        <Row label="Demo Type">
          <select value={form.demo_type} onChange={(e) => set("demo_type", e.target.value)} className={inputCls}>
            <option value="">— none —</option>
            {["crm", "voice", "automation", "vision", "erp", "analytics"].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </Row>
      </Section>

      {/* Descriptions */}
      <Section label="Content">
        <Row label="Short Description (EN)" required>
          <textarea
            value={form.short_desc_en}
            onChange={(e) => set("short_desc_en", e.target.value)}
            rows={2}
            className={inputCls + " resize-none"}
            placeholder="One-line description shown on solution cards."
          />
        </Row>
        <Row label="Long Description (EN)">
          <textarea
            value={form.long_desc_en}
            onChange={(e) => set("long_desc_en", e.target.value)}
            rows={5}
            className={inputCls + " resize-none"}
            placeholder="Full description shown on the solution detail page."
          />
        </Row>
        <Row label="Industries (comma-separated)">
          <input
            value={form.industries}
            onChange={(e) => set("industries", e.target.value)}
            className={inputCls}
            placeholder="Retail, Healthcare, Finance"
          />
        </Row>
        <Row label="ROI Estimate">
          <input
            value={form.roi_estimate}
            onChange={(e) => set("roi_estimate", e.target.value)}
            className={inputCls}
            placeholder="34% higher close rate, 2× faster sales cycle"
          />
        </Row>
      </Section>

      {/* Flags */}
      <Section label="Visibility">
        <div className="flex flex-col gap-3">
          {([
            ["is_featured", "Featured (shown as wide card on /solutions)"],
            ["is_published", "Published (visible on public site)"],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form[key]}
                onChange={(e) => set(key, e.target.checked)}
                className="accent-cyan-500 size-4"
              />
              <span className="font-body text-sm text-text-secondary">{label}</span>
            </label>
          ))}
        </div>
      </Section>

      {/* Client Assignment */}
      <Section label="Client Assignment">
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={assign.enabled}
            onChange={e => setAssign(p => ({ ...p, enabled: e.target.checked }))}
            className="accent-cyan-500 size-4"
          />
          <span className="font-body text-sm text-text-secondary">
            Assign this solution to a client immediately after creation
          </span>
        </label>

        {assign.enabled && (
          <div className="flex flex-col gap-4 mt-2 pl-7">
            <Row label="Client *">
              <select
                value={assign.client_id}
                onChange={e => setAssign(p => ({ ...p, client_id: e.target.value }))}
                className={inputCls}
              >
                <option value="">— select client —</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}{c.company_name ? ` (${c.company_name})` : ""}
                  </option>
                ))}
              </select>
            </Row>

            <Row label="Billing Cycle">
              <select
                value={assign.billing_cycle}
                onChange={e => setAssign(p => ({ ...p, billing_cycle: e.target.value as AssignState["billing_cycle"] }))}
                className={inputCls}
              >
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
                <option value="one_time">One-time</option>
              </select>
            </Row>

            <Row label="Price (AMD)">
              <input
                type="number"
                min={0}
                value={assign.price_amd}
                onChange={e => setAssign(p => ({ ...p, price_amd: e.target.value }))}
                className={inputCls}
                placeholder="150000"
              />
            </Row>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={assign.create_project}
                onChange={e => setAssign(p => ({ ...p, create_project: e.target.checked }))}
                className="accent-cyan-500 size-4"
              />
              <span className="font-body text-sm text-text-secondary">
                Automatically create a project in the Developer panel
              </span>
            </label>

            {assign.create_project && (
              <Row label="Assign Developer">
                <select
                  value={assign.developer_id}
                  onChange={e => setAssign(p => ({ ...p, developer_id: e.target.value }))}
                  className={inputCls}
                >
                  <option value="">— select developer —</option>
                  {developers.map(d => (
                    <option key={d.id} value={d.id}>{d.full_name}</option>
                  ))}
                </select>
              </Row>
            )}
          </div>
        )}
      </Section>

      {/* Actions */}
      <div className="flex items-center gap-3 pb-8 flex-wrap">
        <Button variant="filled" size="md" onClick={() => void save(true)} disabled={saving}>
          {saving ? "Saving..." : "Save & Publish"}
        </Button>
        <Button variant="outlined" size="md" onClick={() => void save(false)} disabled={saving}>
          Save as Draft
        </Button>
        <button
          onClick={() => router.back()}
          className="ml-auto font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors min-h-[36px] px-2"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

const inputCls = "w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors";

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{label}</span>
        <div className="flex-1 h-px bg-bg-border" />
      </div>
      {children}
    </div>
  );
}

function Row({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
        {label}{required && " *"}
      </label>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}
