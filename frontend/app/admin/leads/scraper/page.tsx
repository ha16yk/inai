"use client";

import { useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";

// ── Types ─────────────────────────────────────────────────────────────────────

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

// ── Constants ─────────────────────────────────────────────────────────────────

const PRESET_QUERIES = [
  { label: "Restaurants", query: "restaurant" },
  { label: "Hotels", query: "hotel" },
  { label: "Retail shops", query: "retail store" },
  { label: "Beauty salons", query: "beauty salon" },
  { label: "Dentists", query: "dentist clinic" },
  { label: "Auto service", query: "car service auto repair" },
  { label: "Gyms", query: "gym fitness center" },
  { label: "Pharmacies", query: "pharmacy" },
  { label: "Real estate", query: "real estate agency" },
  { label: "Banks", query: "bank" },
  { label: "Travel agencies", query: "travel agency" },
  { label: "IT companies", query: "IT company software" },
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

// ── Main page ─────────────────────────────────────────────────────────────────

export default function LeadScraperPage() {
  const [query,    setQuery]    = useState("restaurant");
  const [location, setLocation] = useState("Yerevan, Armenia");
  const [limit,    setLimit]    = useState(10);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [setupInfo, setSetupInfo] = useState<Record<string, string> | null>(null);
  const [results,  setResults]  = useState<ScrapedBusiness[]>([]);
  const [saved,    setSaved]    = useState<Set<string>>(new Set());
  const [saving,   setSaving]   = useState<string | null>(null);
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
    } catch (e) {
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
          name: biz.name,
          company: biz.name,
          email: null,
          phone: biz.phone,
          address: biz.address,
          source: biz.source,
          pain_points: biz.pain_points,
          maps_url: biz.maps_url,
          rating: biz.rating,
          review_count: biz.review_count,
          notes: biz.sample_reviews[0] ?? "",
        }),
      });
      if (res.ok || res.status === 409) {
        setSaved(prev => new Set(prev).add(biz.place_id));
      } else {
        const d = await res.json() as { error?: string };
        setSaveError(d.error ?? `Save failed (HTTP ${res.status}). Run migration 028_leads_columns.sql in Supabase if this persists.`);
      }
    } catch {
      setSaveError("Network error — could not save lead.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="p-4 md:p-8 max-w-6xl">
      {/* Header */}
      <div className="pt-2 pb-6">
        <BracketLabel>Lead Generation</BracketLabel>
        <h1 className="font-display text-2xl md:text-3xl font-black text-text-primary tracking-tight mt-2">
          Business Scraper
        </h1>
        <p className="font-body text-sm text-text-muted mt-1">
          Find businesses with customer experience problems on Google Maps. High pain scores = hot leads.
        </p>
      </div>

      {/* Search form */}
      <div className="border border-bg-border bg-bg-surface p-4 md:p-5 mb-6 flex flex-col gap-4">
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
          {/* Query input */}
          <div className="flex flex-col gap-1">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">
              Search Query
            </label>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && void scrape()}
              placeholder="e.g. restaurant, hotel, pharmacy..."
              className="bg-bg-card border border-bg-border px-3 py-2 min-h-[44px] font-body text-base text-text-primary focus:outline-none focus:border-cyan-primary/60 placeholder:text-text-muted"
            />
          </div>

          {/* Location */}
          <div className="flex flex-col gap-1">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">
              Location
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

          {/* Limit */}
          <div className="flex flex-col gap-1">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">
              Max Results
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
            {loading ? "Scanning…" : "Scan for Leads"}
          </button>
          <span className="font-mono text-[9px] text-text-muted">
            Searches Google Maps · Analyses reviews · Detects pain points
          </span>
        </div>
      </div>

      {/* Setup instructions */}
      {setupInfo && (
        <div className="mb-6 border border-yellow-400/30 bg-yellow-400/5 p-5">
          <div className="font-mono text-[10px] text-yellow-400 uppercase tracking-widest mb-3">
            Setup Required — Google Places API Key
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

      {/* Error */}
      {error && !setupInfo && (
        <div className="mb-6 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
          {error}
        </div>
      )}

      {/* Results */}
      {saveError && (
        <div className="mb-4 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400 flex items-start justify-between gap-3">
          <span>{saveError}</span>
          <button onClick={() => setSaveError(null)} className="shrink-0 hover:text-red-300">×</button>
        </div>
      )}

      {results.length > 0 && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="font-mono text-[10px] text-text-muted uppercase tracking-widest">
              {results.length} businesses found · sorted by pain score
            </div>
            <div className="font-mono text-[9px] text-text-muted">
              {saved.size} saved as leads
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
              {/* Top bar — pain score indicator */}
              <div className={`h-0.5 ${
                biz.pain_score >= 70 ? "bg-red-400" : biz.pain_score >= 40 ? "bg-yellow-400" : "bg-green-400"
              }`} style={{ width: `${biz.pain_score}%` }} />

              <div className="p-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  {/* Business info */}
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
                          HOT LEAD
                        </span>
                      )}
                    </div>

                    <p className="font-mono text-[10px] text-text-muted mb-2">{biz.address}</p>

                    {/* Rating */}
                    {biz.rating != null && (
                      <div className="flex items-center gap-2 mb-2">
                        <StarRating rating={biz.rating} />
                        {biz.review_count != null && (
                          <span className="font-mono text-[9px] text-text-muted">
                            {biz.review_count.toLocaleString()} reviews
                          </span>
                        )}
                      </div>
                    )}

                    {/* Pain points */}
                    {biz.pain_points.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {biz.pain_points.map(p => <PainBadge key={p} label={p} />)}
                      </div>
                    )}

                    {/* Pain score */}
                    <div className="mb-3">
                      <div className="font-mono text-[8px] text-text-muted uppercase tracking-widest mb-1">
                        Pain Score
                      </div>
                      <ScoreBar score={biz.pain_score} />
                    </div>

                    {/* Sample reviews */}
                    {biz.sample_reviews.length > 0 && (
                      <details className="group">
                        <summary className="font-mono text-[9px] text-text-muted cursor-pointer hover:text-text-primary transition-colors select-none">
                          View sample reviews ({biz.sample_reviews.length})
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

                  {/* Right side — actions */}
                  <div className="flex flex-col sm:items-end gap-2 shrink-0">
                    {/* Contact info */}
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
                        Open on Maps →
                      </a>
                    </div>

                    {/* Save as lead button */}
                    <button
                      onClick={() => void saveLead(biz)}
                      disabled={saved.has(biz.place_id) || saving === biz.place_id}
                      className={`mt-2 font-mono text-[10px] uppercase tracking-widest px-3 py-2 min-h-[36px] border transition-colors disabled:opacity-50 self-start sm:self-auto ${
                        saved.has(biz.place_id)
                          ? "border-green-500/40 text-green-400 bg-green-500/5 cursor-default"
                          : "border-cyan-primary/40 text-cyan-primary hover:bg-cyan-primary/10"
                      }`}
                    >
                      {saving === biz.place_id ? "Saving…" : saved.has(biz.place_id) ? "✓ Saved" : "Add Lead"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loading && results.length === 0 && !error && (
        <div className="border border-dashed border-bg-border py-20 text-center">
          <div className="font-mono text-xs text-text-muted">Search for businesses above to find leads</div>
          <div className="font-mono text-[10px] text-text-muted opacity-60 mt-2">
            InAi will analyse reviews and score pain points automatically
          </div>
        </div>
      )}
    </div>
  );
}
