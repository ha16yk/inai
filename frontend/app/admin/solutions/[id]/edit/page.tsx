"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";

const CATEGORIES  = ["crm", "ai_agents", "automations", "computer_vision", "erp", "analytics"] as const;
const TIERS       = ["starter", "growth", "enterprise"] as const;

interface FormState {
  slug: string;
  category: string;
  title_en: string;
  title_hy: string;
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

function slugify(str: string) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export default function EditSolutionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router  = useRouter();

  const [form,        setFormState] = useState<FormState | null>(null);
  const [slugEdited,  setSlugEdited] = useState(false);
  const [loading,     setLoading]   = useState(true);
  const [saving,      setSaving]    = useState(false);
  const [deleting,    setDeleting]  = useState(false);
  const [error,       setError]     = useState<string | null>(null);
  const [fetchError,  setFetchError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/admin/solutions/${id}`)
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then((d: Record<string, unknown>) => {
        setFormState({
          slug:              String(d.slug              ?? ""),
          category:          String(d.category          ?? "crm"),
          title_en:          String(d.title_en          ?? ""),
          title_hy:          String(d.title_hy          ?? ""),
          title_ru:          String(d.title_ru          ?? ""),
          short_desc_en:     String(d.short_desc_en     ?? ""),
          long_desc_en:      String(d.long_desc_en      ?? ""),
          industries:        Array.isArray(d.industries) ? (d.industries as string[]).join(", ") : "",
          complexity_rating: typeof d.complexity_rating === "number" ? d.complexity_rating : 3,
          pricing_tier:      String(d.pricing_tier      ?? "starter"),
          pricing_from:      d.pricing_from != null ? String(d.pricing_from) : "",
          roi_estimate:      String(d.roi_estimate      ?? ""),
          demo_type:         String(d.demo_type === "vision" ? "cv" : (d.demo_type ?? "")),
          is_featured:       Boolean(d.is_featured),
          is_published:      Boolean(d.is_published),
        });
        setLoading(false);
      })
      .catch((e: Error) => { setFetchError(e.message); setLoading(false); });
  }, [id]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setFormState((p) => {
      if (!p) return p;
      if (key === "title_en" && !slugEdited) {
        return { ...p, title_en: value as string, slug: slugify(value as string) };
      }
      return { ...p, [key]: value };
    });
  }

  async function save(publish?: boolean) {
    if (!form) return;
    const title = form.title_en.trim();
    const slug  = form.slug.trim();
    if (!title || !slug || !form.category) { setError("Title, slug, and category are required."); return; }
    if (!form.short_desc_en.trim())        { setError("Short description is required.");          return; }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/solutions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          ...(publish !== undefined && { is_published: publish }),
          industries:   form.industries.split(",").map(s => s.trim()).filter(Boolean),
          pricing_from: form.pricing_from ? Number(form.pricing_from) : null,
          complexity_rating: Number(form.complexity_rating),
        }),
      });
      if (!res.ok) {
        const body = await res.json() as { error?: string };
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      router.push("/admin/solutions");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteSolution() {
    if (!confirm("Delete this solution? This cannot be undone.")) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/solutions/${id}`, { method: "DELETE" });
      if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
      router.push("/admin/solutions");
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="p-8 font-mono text-[10px] text-text-muted animate-pulse">Loading solution…</div>
    );
  }

  if (fetchError || !form) {
    return (
      <div className="p-8 flex flex-col gap-4">
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {fetchError ?? "Solution not found."}
        </div>
        <button onClick={() => router.push("/admin/solutions")} className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase self-start">
          ← Back to Solutions
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-3xl flex flex-col gap-8">
      {/* Header */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <BracketLabel variant="default">Admin / Solutions</BracketLabel>
          <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight mt-2">
            Edit Solution
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={deleteSolution}
            disabled={deleting}
            className="font-mono text-[10px] text-red-400/70 hover:text-red-400 tracking-widest uppercase transition-colors min-h-[36px] px-2 disabled:opacity-40"
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
          <button
            onClick={() => router.back()}
            className="font-mono text-[10px] text-text-muted hover:text-text-primary tracking-widest uppercase transition-colors self-start sm:self-auto min-h-[36px] px-2"
          >
            ← Back
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Identity */}
      <Section label="Identity">
        <Row label="Title (EN)" required>
          <input value={form.title_en} onChange={e => set("title_en", e.target.value)} className={inputCls} />
        </Row>
        <Row label="Slug" required>
          <input
            value={form.slug}
            onChange={e => { setSlugEdited(true); set("slug", e.target.value); }}
            className={inputCls}
          />
        </Row>
        <Row label="Title (AM)">
          <input value={form.title_hy} onChange={e => set("title_hy", e.target.value)} className={inputCls} />
        </Row>
        <Row label="Title (RU)">
          <input value={form.title_ru} onChange={e => set("title_ru", e.target.value)} className={inputCls} />
        </Row>
      </Section>

      {/* Category & Pricing */}
      <Section label="Category & Pricing">
        <Row label="Category" required>
          <select value={form.category} onChange={e => set("category", e.target.value)} className={inputCls}>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Row>
        <Row label="Pricing Tier">
          <select value={form.pricing_tier} onChange={e => set("pricing_tier", e.target.value)} className={inputCls}>
            {TIERS.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </Row>
        <Row label="Price from (AMD)">
          <input type="number" value={form.pricing_from} onChange={e => set("pricing_from", e.target.value)} className={inputCls} placeholder="600000" />
        </Row>
        <Row label="Complexity (1–5)">
          <input type="range" min={1} max={5} step={1} value={form.complexity_rating}
            onChange={e => set("complexity_rating", Number(e.target.value))} className="w-full accent-cyan-500" />
          <span className="font-mono text-xs text-cyan-primary ml-2">{form.complexity_rating}</span>
        </Row>
        <Row label="Demo Type">
          <select value={form.demo_type} onChange={e => set("demo_type", e.target.value)} className={inputCls}>
            <option value="">— none —</option>
            {["crm", "voice", "automation", "cv", "erp", "analytics"].map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </Row>
      </Section>

      {/* Content */}
      <Section label="Content">
        <Row label="Short Description (EN)" required>
          <textarea value={form.short_desc_en} onChange={e => set("short_desc_en", e.target.value)}
            rows={2} className={inputCls + " resize-none"} />
        </Row>
        <Row label="Long Description (EN)">
          <textarea value={form.long_desc_en} onChange={e => set("long_desc_en", e.target.value)}
            rows={5} className={inputCls + " resize-none"} />
        </Row>
        <Row label="Industries (comma-separated)">
          <input value={form.industries} onChange={e => set("industries", e.target.value)} className={inputCls} placeholder="Retail, Healthcare" />
        </Row>
        <Row label="ROI Estimate">
          <input value={form.roi_estimate} onChange={e => set("roi_estimate", e.target.value)} className={inputCls} placeholder="34% higher close rate" />
        </Row>
      </Section>

      {/* Visibility */}
      <Section label="Visibility">
        <div className="flex flex-col gap-3">
          {([
            ["is_featured",  "Featured (shown as wide card on /solutions)"],
            ["is_published", "Published (visible on public site)"],
          ] as const).map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 cursor-pointer">
              <input type="checkbox" checked={form[key]} onChange={e => set(key, e.target.checked)} className="accent-cyan-500 size-4" />
              <span className="font-body text-sm text-text-secondary">{label}</span>
            </label>
          ))}
        </div>
      </Section>

      {/* Actions */}
      <div className="flex items-center gap-3 pb-8 flex-wrap">
        <Button variant="filled" size="md" onClick={() => void save(true)} disabled={saving || deleting}>
          {saving ? "Saving…" : "Save & Publish"}
        </Button>
        <Button variant="outlined" size="md" onClick={() => void save(false)} disabled={saving || deleting}>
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
