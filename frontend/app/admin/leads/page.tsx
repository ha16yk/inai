"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

// ── Leads types ───────────────────────────────────────────────────────────────

interface Lead {
  id: string;
  name: string;
  email: string;
  company: string | null;
  phone: string | null;
  status: string;
  qualification_score: number | null;
  source: string;
  follow_up_count: number;
  created_at: string;
  message: string | null;
}

const STATUSES = ["all", "new", "contacted", "qualified", "converted"] as const;
type Status = (typeof STATUSES)[number];

const STATUS_STYLES: Record<string, string> = {
  new:       "text-text-muted   border-bg-border",
  contacted: "text-blue-400     border-blue-400/30   bg-blue-400/5",
  qualified: "text-yellow-400   border-yellow-400/30 bg-yellow-400/5",
  converted: "text-cyan-primary border-cyan-primary/30 bg-cyan-primary/5",
};

const STATUS_COUNTS: Record<string, string> = {
  all:       "border-text-secondary text-text-primary bg-bg-card",
  new:       "border-text-muted text-text-muted",
  contacted: "border-blue-400/40 text-blue-400",
  qualified: "border-yellow-400/40 text-yellow-400",
  converted: "border-cyan-primary/40 text-cyan-primary",
};

function ScoreDots({ score }: { score: number | null }) {
  if (score === null) return <span className="font-mono text-[10px] text-text-muted">—</span>;
  const filled = Math.round(score / 20);
  return (
    <div className="flex items-center gap-1">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="size-1.5 rounded-full"
          style={{ background: i < filled ? "#00d4d0" : "#1a1a2e" }}
        />
      ))}
      <span className="font-mono text-[9px] text-text-muted ml-1">{score}</span>
    </div>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── Scraper types ─────────────────────────────────────────────────────────────

interface ScrapedBusiness {
  source: "google" | "yandex" | "2gis" | "tripadvisor";
  place_id: string;
  name: string;
  address: string;
  phone: string | null;
  website: string | null;
  rating: number | null;
  review_count: number | null;
  maps_url: string;
  pain_points: string[];
  pain_score: number;
  sample_reviews: string[];
  category: string | null;
}

const PRESET_QUERIES = [
  { label: "Restaurants",     query: "restaurant" },
  { label: "Hotels",          query: "hotel" },
  { label: "Retail shops",    query: "retail store" },
  { label: "Beauty salons",   query: "beauty salon" },
  { label: "Dentists",        query: "dentist clinic" },
  { label: "Auto service",    query: "car service auto repair" },
  { label: "Gyms",            query: "gym fitness center" },
  { label: "Pharmacies",      query: "pharmacy" },
  { label: "Real estate",     query: "real estate agency" },
  { label: "Banks",           query: "bank" },
  { label: "Travel agencies", query: "travel agency" },
  { label: "IT companies",    query: "IT company software" },
];

const ARMENIAN_CITIES = [
  "Yerevan, Armenia",
  "Gyumri, Armenia",
  "Vanadzor, Armenia",
  "Vagharshapat (Etchmiadzin), Armenia",
  "Hrazdan, Armenia",
  "Abovyan, Armenia",
  "Kapan, Armenia",
];

const PAIN_COLORS: Record<string, string> = {
  "Poor customer support":    "bg-red-500/15 text-red-400 border-red-500/30",
  "Rude staff":               "bg-orange-500/15 text-orange-400 border-orange-500/30",
  "Slow service":             "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  "Order / delivery issues":  "bg-purple-500/15 text-purple-400 border-purple-500/30",
  "Hard to contact":          "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "Billing / pricing issues": "bg-pink-500/15 text-pink-400 border-pink-500/30",
  "Outdated processes":       "bg-cyan-500/15 text-cyan-primary border-cyan-500/30",
  "Disorganized operations":  "bg-gray-500/15 text-gray-400 border-gray-500/30",
};

function PainBadge({ label }: { label: string }) {
  const cls = PAIN_COLORS[label] ?? "bg-bg-card text-text-muted border-bg-border";
  return (
    <span className={`font-mono text-[8px] uppercase tracking-widest border px-1.5 py-0.5 ${cls}`}>
      {label}
    </span>
  );
}

function ScoreBar({ score }: { score: number }) {
  const color = score >= 70 ? "bg-red-400" : score >= 40 ? "bg-yellow-400" : "bg-green-400";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1 bg-bg-border rounded-full overflow-hidden">
        <div className={`h-full ${color} transition-all`} style={{ width: `${score}%` }} />
      </div>
      <span className={`font-mono text-[9px] font-bold ${
        score >= 70 ? "text-red-400" : score >= 40 ? "text-yellow-400" : "text-green-400"
      }`}>{score}</span>
    </div>
  );
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="font-mono text-[10px] text-yellow-400">
      {"★".repeat(Math.round(rating))}{"☆".repeat(5 - Math.round(rating))}
      <span className="text-text-muted ml-1">{rating.toFixed(1)}</span>
    </span>
  );
}

// ── Tab components ────────────────────────────────────────────────────────────

function LeadsTab() {
  const t = useT();
  const searchParams = useSearchParams();
  const [leads, setLeads]               = useState<Lead[]>([]);
  const [loading, setLoading]           = useState(true);
  const [activeStatus, setActiveStatus] = useState<Status>(
    (searchParams.get("status") as Status) ?? "all",
  );
  const [query, setQuery]               = useState("");
  const [expanded, setExpanded]         = useState<string | null>(null);
  const [fetchError, setFetchError]     = useState<string | null>(null);

  const load = useCallback((status: Status, q: string) => {
    setLoading(true);
    setFetchError(null);
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (q) params.set("q", q);
    fetch(`/api/clients/leads?${params}`)
      .then(async (r) => {
        const d = await r.json() as unknown;
        if (!r.ok) {
          setFetchError((d as { error?: string }).error ?? `HTTP ${r.status}`);
          setLeads([]);
        } else {
          setLeads(Array.isArray(d) ? d : []);
        }
        setLoading(false);
      })
      .catch((e: unknown) => {
        setFetchError(e instanceof Error ? e.message : "Network error");
        setLoading(false);
      });
  }, []);

  useEffect(() => { load(activeStatus, query); }, [activeStatus, query, load]);

  async function updateStatus(id: string, status: string) {
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    await fetch(`/api/clients/leads/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  }

  const counts: Record<Status, number> = {
    all:       leads.length,
    new:       leads.filter((l) => l.status === "new").length,
    contacted: leads.filter((l) => l.status === "contacted").length,
    qualified: leads.filter((l) => l.status === "qualified").length,
    converted: leads.filter((l) => l.status === "converted").length,
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setActiveStatus(s)}
              className={`font-mono text-[10px] tracking-widest uppercase px-3 py-2 min-h-[36px] border transition-colors duration-150 ${
                activeStatus === s
                  ? STATUS_COUNTS[s]
                  : "border-bg-border text-text-muted hover:border-text-muted"
              }`}
            >
              {s === "all" ? t("admin.leads.status.all") : s}{" "}
              <span className="opacity-60">({counts[s]})</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-sm">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("admin.leads.searchPlaceholder")}
            className="w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2 pl-8 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors"
          />
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-xs">⌕</span>
        </div>
      </div>

      {/* Fetch error */}
      {fetchError && (
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {t("admin.leads.failedToLoad")} {fetchError}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <div className="py-16 text-center font-mono text-sm text-text-muted border border-bg-border">
          {t("admin.leads.noLeads")}
        </div>
      ) : (
        <div className="border border-bg-border overflow-x-auto -mx-4 md:mx-0">
          <table className="w-full min-w-[800px]">
            <thead>
              <tr className="border-b border-bg-border bg-bg-card">
                {[
                  t("admin.leads.tableHeaders.name"),
                  t("admin.leads.tableHeaders.company"),
                  t("admin.leads.tableHeaders.source"),
                  t("admin.leads.tableHeaders.score"),
                  t("admin.leads.tableHeaders.status"),
                  t("admin.leads.tableHeaders.submitted"),
                  "",
                ].map((h) => (
                  <th
                    key={h}
                    className="text-left py-2.5 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <>
                  <tr
                    key={lead.id}
                    onClick={() => setExpanded((p) => (p === lead.id ? null : lead.id))}
                    className="border-b border-bg-border/50 hover:bg-bg-card transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div>
                        <p className="font-body text-sm text-text-primary">{lead.name}</p>
                        <p className="font-mono text-[10px] text-text-muted">{lead.email}</p>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-body text-xs text-text-secondary">
                      {lead.company ?? "—"}
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-text-muted uppercase tracking-wide">
                      {lead.source}
                    </td>
                    <td className="py-3 px-4">
                      <ScoreDots score={lead.qualification_score} />
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border ${
                          STATUS_STYLES[lead.status] ?? STATUS_STYLES.new
                        }`}
                      >
                        {lead.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-text-muted">
                      {timeAgo(lead.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={lead.status}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => void updateStatus(lead.id, e.target.value)}
                        className="bg-bg-base border border-bg-border text-text-secondary font-mono text-[10px] px-2 py-1.5 min-h-[32px] outline-none hover:border-text-muted transition-colors"
                      >
                        {STATUSES.filter((s) => s !== "all").map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                  </tr>

                  {expanded === lead.id && (
                    <tr key={`${lead.id}-exp`} className="border-b border-bg-border/50 bg-bg-card/50">
                      <td colSpan={7} className="px-4 py-4">
                        <div className="flex flex-col gap-2">
                          {lead.phone && (
                            <p className="font-mono text-xs text-text-secondary">
                              <span className="text-text-muted">{t("admin.leads.phone")} </span>{lead.phone}
                            </p>
                          )}
                          {lead.message ? (
                            <p className="font-body text-xs text-text-secondary leading-relaxed max-w-2xl">
                              <span className="font-mono text-text-muted">{t("admin.leads.message")} </span>
                              {lead.message}
                            </p>
                          ) : (
                            <p className="font-mono text-xs text-text-muted italic">{t("admin.leads.noMessage")}</p>
                          )}
                          <p className="font-mono text-[10px] text-text-muted">
                            {t("admin.leads.followUps")} {lead.follow_up_count} · {t("admin.leads.submittedLabel")} {new Date(lead.created_at).toLocaleString()}
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ScraperTab() {
  const t = useT();
  const [query,     setQuery]     = useState("restaurant");
  const [location,  setLocation]  = useState("Yerevan, Armenia");
  const [limit,     setLimit]     = useState(10);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState<string | null>(null);
  const [setupInfo, setSetupInfo] = useState<Record<string, string> | null>(null);
  const [results,   setResults]   = useState<ScrapedBusiness[]>([]);
  const [saved,     setSaved]     = useState<Set<string>>(new Set());
  const [saving,    setSaving]    = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function scrape() {
    if (!query.trim() || loading) return;
    setLoading(true);
    setError(null);
    setSetupInfo(null);
    setResults([]);

    try {
      const res = await fetch("/api/admin/leads/scraper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), location: location.trim(), limit }),
      });
      const data = await res.json() as {
        results?: ScrapedBusiness[];
        error?: string;
        setup_instructions?: Record<string, string>;
      };
      if (!res.ok) {
        setError(data.error ?? `HTTP ${res.status}`);
        if (data.setup_instructions) setSetupInfo(data.setup_instructions);
        return;
      }
      setResults(data.results ?? []);
    } catch {
      setError("Network error — make sure the app is running.");
    } finally {
      setLoading(false);
    }
  }

  async function saveLead(biz: ScrapedBusiness) {
    if (saved.has(biz.place_id) || saving === biz.place_id) return;
    setSaving(biz.place_id);
    setSaveError(null);

    try {
      const res = await fetch("/api/admin/leads/scraper/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name:         biz.name,
          company:      biz.name,
          email:        null,
          phone:        biz.phone,
          address:      biz.address,
          source:       biz.source,
          pain_points:  biz.pain_points,
          maps_url:     biz.maps_url,
          rating:       biz.rating,
          review_count: biz.review_count,
          notes:        biz.sample_reviews[0] ?? "",
        }),
      });
      if (res.ok || res.status === 409) {
        setSaved(prev => new Set(prev).add(biz.place_id));
      } else {
        const d = await res.json() as { error?: string };
        setSaveError(d.error ?? `Save failed (HTTP ${res.status}). Run migration 031_fixes.sql in Supabase SQL editor to add the required columns.`);
      }
    } catch {
      setSaveError("Network error — could not save lead.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="font-body text-sm text-text-muted">
        {t("admin.leads.scraper.description")}
      </p>

      {/* Search form */}
      <div className="border border-bg-border bg-bg-surface p-4 md:p-5 flex flex-col gap-4">
        {/* Preset queries */}
        <div className="flex flex-wrap gap-1.5">
          {PRESET_QUERIES.map(p => (
            <button
              key={p.query}
              onClick={() => setQuery(p.query)}
              className={`font-mono text-[9px] uppercase tracking-widest px-3 py-2 min-h-[36px] border transition-colors ${
                query === p.query
                  ? "bg-cyan-primary/10 border-cyan-primary/40 text-cyan-primary"
                  : "border-bg-border text-text-muted hover:text-text-primary hover:border-bg-border/80"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex flex-col gap-1">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">
              {t("admin.leads.scraper.searchQuery")}
            </label>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && void scrape()}
              placeholder={t("admin.leads.scraper.searchPlaceholder")}
              className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">
              {t("admin.leads.scraper.location")}
            </label>
            <input
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="Yerevan, Armenia"
              list="cities-list"
              className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
            />
            <datalist id="cities-list">
              {ARMENIAN_CITIES.map(c => <option key={c} value={c} />)}
            </datalist>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">
              {t("admin.leads.scraper.maxResults")}
            </label>
            <select
              value={limit}
              onChange={e => setLimit(Number(e.target.value))}
              className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60"
            >
              <option value={5}>5 results</option>
              <option value={10}>10 results</option>
              <option value={15}>15 results</option>
              <option value={20}>20 results</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            onClick={() => void scrape()}
            disabled={loading || !query.trim()}
            className="font-mono text-[10px] uppercase tracking-widest px-5 py-3 min-h-[44px] bg-cyan-primary text-bg-base hover:bg-cyan-primary/80 transition-colors disabled:opacity-40 self-start sm:self-auto"
          >
            {loading ? t("admin.leads.scraper.scanning") : t("admin.leads.scraper.scan")}
          </button>
          <span className="font-mono text-[9px] text-text-muted">
            {t("admin.leads.scraper.scanDesc")}
          </span>
        </div>
      </div>

      {/* Setup instructions */}
      {setupInfo && (
        <div className="border border-yellow-400/30 bg-yellow-400/5 p-5">
          <div className="font-mono text-[10px] text-yellow-400 uppercase tracking-widest mb-3">
            {t("admin.leads.scraper.setupRequired")}
          </div>
          <div className="flex flex-col gap-1.5">
            {Object.entries(setupInfo).map(([k, v]) => (
              <div key={k} className="font-mono text-[10px] text-text-secondary">
                <span className="text-cyan-primary mr-2">{k.replace("step", "Step ")}.</span>{v}
              </div>
            ))}
          </div>
          <p className="font-mono text-[9px] text-text-muted mt-3 opacity-70">
            The Google Places API is free for up to 1,000 requests/month. Add GOOGLE_PLACES_API_KEY to frontend/.env.local
          </p>
        </div>
      )}

      {/* Scrape error */}
      {error && !setupInfo && (
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Save error */}
      {saveError && (
        <div className="px-4 py-3 border border-orange-500/30 bg-orange-500/5 font-mono text-xs text-orange-400 flex items-start justify-between gap-3">
          <span>{saveError}</span>
          <button onClick={() => setSaveError(null)} className="shrink-0 hover:text-orange-300">×</button>
        </div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="font-mono text-[10px] text-text-muted uppercase tracking-widest">
              {results.length} {t("admin.leads.scraper.found")}
            </div>
            <div className="font-mono text-[9px] text-text-muted">
              {saved.size} {t("admin.leads.scraper.savedLeads")}
            </div>
          </div>

          {results.map(biz => (
            <div
              key={biz.place_id}
              className={`border bg-bg-surface transition-colors ${
                biz.pain_score >= 70
                  ? "border-red-500/30"
                  : biz.pain_score >= 40
                  ? "border-yellow-400/30"
                  : "border-bg-border"
              }`}
            >
              <div className={`h-0.5 ${
                biz.pain_score >= 70 ? "bg-red-400" : biz.pain_score >= 40 ? "bg-yellow-400" : "bg-green-400"
              }`} style={{ width: `${biz.pain_score}%` }} />

              <div className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-body text-base font-semibold text-text-primary">{biz.name}</h3>
                      {biz.category && (
                        <span className="font-mono text-[8px] text-text-muted border border-bg-border px-1.5 py-0.5 capitalize">
                          {biz.category}
                        </span>
                      )}
                      {biz.pain_score >= 70 && (
                        <span className="font-mono text-[8px] text-red-400 border border-red-500/30 bg-red-500/5 px-1.5 py-0.5">
                          {t("admin.leads.scraper.hotLead")}
                        </span>
                      )}
                    </div>

                    <p className="font-mono text-[10px] text-text-muted mb-2">{biz.address}</p>

                    {biz.rating != null && (
                      <div className="flex items-center gap-2 mb-2">
                        <StarRating rating={biz.rating} />
                        {biz.review_count != null && (
                          <span className="font-mono text-[9px] text-text-muted">
                            {biz.review_count.toLocaleString()} {t("admin.leads.scraper.reviews")}
                          </span>
                        )}
                      </div>
                    )}

                    {biz.pain_points.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {biz.pain_points.map(p => <PainBadge key={p} label={p} />)}
                      </div>
                    )}

                    <div className="mb-3">
                      <div className="font-mono text-[8px] text-text-muted uppercase tracking-widest mb-1">
                        {t("admin.leads.scraper.painScore")}
                      </div>
                      <ScoreBar score={biz.pain_score} />
                    </div>

                    {biz.sample_reviews.length > 0 && (
                      <details className="group">
                        <summary className="font-mono text-[9px] text-text-muted cursor-pointer hover:text-text-primary transition-colors select-none">
                          {t("admin.leads.scraper.viewReviews")} ({biz.sample_reviews.length})
                        </summary>
                        <div className="mt-2 flex flex-col gap-2">
                          {biz.sample_reviews.map((r, i) => (
                            <div key={i} className="text-[11px] font-body text-text-muted italic border-l-2 border-bg-border pl-3 leading-relaxed line-clamp-3">
                              &ldquo;{r}&rdquo;
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>

                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    <div className="flex flex-col sm:items-end gap-1 sm:text-right">
                      {biz.phone && (
                        <a href={`tel:${biz.phone}`} className="font-mono text-[10px] text-cyan-primary hover:underline">
                          {biz.phone}
                        </a>
                      )}
                      {biz.website && (
                        <a href={biz.website} target="_blank" rel="noopener noreferrer"
                          className="font-mono text-[10px] text-text-muted hover:text-text-primary transition-colors truncate max-w-[240px] sm:max-w-[160px]">
                          {biz.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                        </a>
                      )}
                      <a href={biz.maps_url} target="_blank" rel="noopener noreferrer"
                        className="font-mono text-[10px] text-text-muted hover:text-cyan-primary transition-colors">
                        {t("admin.leads.scraper.openOnMaps")}
                      </a>
                    </div>

                    <button
                      onClick={() => void saveLead(biz)}
                      disabled={saved.has(biz.place_id) || saving === biz.place_id}
                      className={`mt-2 font-mono text-[10px] uppercase tracking-widest px-3 py-2 min-h-[36px] border transition-colors disabled:opacity-50 self-start sm:self-auto ${
                        saved.has(biz.place_id)
                          ? "border-green-500/40 text-green-400 bg-green-500/5 cursor-default"
                          : "border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10"
                      }`}
                    >
                      {saving === biz.place_id ? t("admin.leads.scraper.saving") : saved.has(biz.place_id) ? t("admin.leads.scraper.saved") : t("admin.leads.scraper.addLead")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && results.length === 0 && !error && (
        <div className="border border-dashed border-bg-border py-20 text-center">
          <div className="font-mono text-xs text-text-muted">{t("admin.leads.scraper.noResults")}</div>
          <div className="font-mono text-[10px] text-text-muted opacity-60 mt-2">
            {t("admin.leads.scraper.noResultsHint")}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Registered Users Tab ─────────────────────────────────────────────────────

interface RegisteredUser {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: string;
  created_at: string;
  last_sign_in: string | null;
  banned: boolean;
  email_confirmed: boolean;
  provider: string;
}

function exportUsersCSV(users: RegisteredUser[]) {
  const header = ["Full Name", "Email", "Phone", "Role", "Signup Date", "Last Sign In", "Source", "Status"];
  const rows = users.map((u) => [
    u.full_name ?? "",
    u.email,
    u.phone ?? "",
    u.role,
    u.created_at ? new Date(u.created_at).toLocaleDateString("en-GB") : "",
    u.last_sign_in ? new Date(u.last_sign_in).toLocaleDateString("en-GB") : "",
    u.provider,
    u.banned ? "banned" : "active",
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `inai-users-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function UsersTab() {
  const t = useT();
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | "client" | "developer" | "admin">("all");

  useEffect(() => {
    fetch("/api/admin/users")
      .then(async (r) => {
        const d = await r.json() as unknown;
        if (!r.ok) {
          setError((d as { error?: string }).error ?? `HTTP ${r.status}`);
        } else {
          setUsers(Array.isArray(d) ? d : []);
        }
        setLoading(false);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Network error");
        setLoading(false);
      });
  }, []);

  const filtered = users.filter((u) => {
    const matchRole = roleFilter === "all" || u.role === roleFilter;
    const matchQuery = !query ||
      (u.full_name ?? "").toLowerCase().includes(query.toLowerCase()) ||
      u.email.toLowerCase().includes(query.toLowerCase()) ||
      (u.phone ?? "").includes(query);
    return matchRole && matchQuery;
  });

  const ROLE_STYLES: Record<string, string> = {
    admin:     "text-cyan-primary border-cyan-primary/30 bg-cyan-primary/5",
    developer: "text-violet-400 border-violet-400/30 bg-violet-400/5",
    client:    "text-text-muted border-bg-border",
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex flex-wrap gap-2">
          {(["all", "client", "developer", "admin"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`font-mono text-[10px] tracking-widest uppercase px-3 py-2 min-h-[36px] border transition-colors ${
                roleFilter === r
                  ? "border-text-secondary text-text-primary bg-bg-card"
                  : "border-bg-border text-text-muted hover:border-text-muted"
              }`}
            >
              {r} <span className="opacity-60">({r === "all" ? users.length : users.filter(u => u.role === r).length})</span>
            </button>
          ))}
        </div>
        <button
          onClick={() => exportUsersCSV(filtered)}
          disabled={filtered.length === 0}
          className="font-mono text-[10px] uppercase tracking-widest px-4 py-2 min-h-[36px] border border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10 transition-colors disabled:opacity-40 self-start sm:self-auto shrink-0"
        >
          {t("admin.leads.users.exportCsv")} ({filtered.length})
        </button>
      </div>

      {/* Search */}
      <div className="relative w-full sm:max-w-sm">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("admin.leads.users.searchPlaceholder")}
          className="w-full bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2 pl-8 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors"
        />
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-xs">⌕</span>
      </div>

      {error && (
        <div className="px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {t("admin.leads.users.failedToLoad")} {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-12 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center font-mono text-sm text-text-muted border border-bg-border">
          {t("admin.leads.users.noUsers")}
        </div>
      ) : (
        <div className="border border-bg-border overflow-x-auto -mx-4 md:mx-0">
          <table className="w-full min-w-[760px]">
            <thead>
              <tr className="border-b border-bg-border bg-bg-card">
                {[
                  t("admin.leads.users.headers.nameEmail"),
                  t("admin.leads.users.headers.phone"),
                  t("admin.leads.users.headers.role"),
                  t("admin.leads.users.headers.source"),
                  t("admin.leads.users.headers.signedUp"),
                  t("admin.leads.users.headers.status"),
                ].map((h) => (
                  <th key={h} className="text-left py-2.5 px-4 font-mono text-[9px] tracking-widest text-text-muted uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-b border-bg-border/50 hover:bg-bg-card transition-colors">
                  <td className="py-3 px-4">
                    <p className="font-body text-sm text-text-primary">{u.full_name || "—"}</p>
                    <p className="font-mono text-[10px] text-text-muted">{u.email}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-text-secondary">
                    {u.phone || <span className="text-text-muted">—</span>}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border ${ROLE_STYLES[u.role] ?? ROLE_STYLES.client}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[10px] text-text-muted uppercase tracking-wide">
                    {u.provider}
                  </td>
                  <td className="py-3 px-4 font-mono text-[10px] text-text-muted">
                    {u.created_at ? new Date(u.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}
                  </td>
                  <td className="py-3 px-4">
                    {u.banned ? (
                      <span className="font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border text-red-400 border-red-400/30 bg-red-400/5">{t("admin.leads.users.banned")}</span>
                    ) : (
                      <span className="font-mono text-[9px] tracking-widest uppercase px-2 py-0.5 border text-emerald-400 border-emerald-400/30 bg-emerald-400/5">{t("admin.leads.users.active")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

type Tab = "leads" | "users" | "scraper";

function LeadsContent() {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>((searchParams.get("tab") as Tab) ?? "leads");

  function switchTab(t: Tab) {
    setTab(t);
    router.replace(`/admin/leads?tab=${t}`, { scroll: false });
  }

  return (
    <div className="p-4 md:p-8 max-w-6xl">
      {/* Header */}
      <div className="pt-2 pb-6">
        <BracketLabel variant="default">{t("admin.leads.badge")}</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight mt-2">
          {t("admin.leads.heading")}
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-0 border-b border-bg-border mb-6 overflow-x-auto">
        {([
          { id: "leads",   label: t("admin.leads.tabs.pipeline")  },
          { id: "users",   label: t("admin.leads.tabs.users") },
          { id: "scraper", label: t("admin.leads.tabs.scraper")   },
        ] as { id: Tab; label: string }[]).map(({ id, label }) => (
          <button
            key={id}
            onClick={() => switchTab(id)}
            className={`font-mono text-[10px] uppercase tracking-widest px-5 py-3 min-h-[44px] border-b-2 transition-colors whitespace-nowrap ${
              tab === id
                ? "border-cyan-primary text-cyan-primary"
                : "border-transparent text-text-muted hover:text-text-primary"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "leads" && <LeadsTab />}
      {tab === "users" && <UsersTab />}
      {tab === "scraper" && <ScraperTab />}
    </div>
  );
}

function LeadsLoading() {
  const t = useT();
  return <div className="p-8 font-mono text-xs text-text-muted animate-pulse">{t("admin.leads.loading")}</div>;
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<LeadsLoading />}>
      <LeadsContent />
    </Suspense>
  );
}
