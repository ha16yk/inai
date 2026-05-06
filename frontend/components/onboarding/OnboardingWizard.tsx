"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface Props {
  userId: string;
  userName?: string;
  onComplete: () => void;
}

const INDUSTRIES = [
  "Retail", "Healthcare", "Real Estate", "Finance",
  "Food & Beverage", "Manufacturing", "Other",
];
const COMPANY_SIZES = ["1-10", "11-50", "51-200", "200+"];
const GOALS = [
  { icon: "🤖", label: "Automate repetitive tasks" },
  { icon: "📈", label: "Increase sales" },
  { icon: "💬", label: "Improve customer support" },
  { icon: "📊", label: "Better data insights" },
  { icon: "🔄", label: "Streamline operations" },
  { icon: "👥", label: "Manage team better" },
];
const REFERRAL_SOURCES = [
  "Google Search", "Social Media", "Friend / Referral", "LinkedIn", "Other",
];

const TOTAL_STEPS = 4;

function ProgressBar({ step }: { step: number }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1).map((s) => (
        <div key={s} className="flex items-center gap-2">
          <div
            className={`size-6 rounded-full flex items-center justify-center text-[10px] font-mono font-bold border transition-colors ${
              step >= s
                ? "bg-cyan-primary border-cyan-primary text-bg-base"
                : "border-bg-border text-text-muted"
            }`}
          >
            {step > s ? "✓" : s}
          </div>
          {s < TOTAL_STEPS && (
            <div className={`h-px w-10 transition-colors ${step > s ? "bg-cyan-primary" : "bg-bg-border"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

export function OnboardingWizard({ userId, userName, onComplete }: Props) {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Step 2 — Business Profile
  const [companyName, setCompanyName]   = useState("");
  const [industry,    setIndustry]      = useState("");
  const [companySize, setCompanySize]   = useState("");
  const [country,     setCountry]       = useState("");
  const [city,        setCity]          = useState("");
  const [website,     setWebsite]       = useState("");

  // Step 3 — Goals
  const [goals, setGoals] = useState<string[]>([]);
  const toggleGoal = (label: string) =>
    setGoals(prev =>
      prev.includes(label) ? prev.filter(g => g !== label) : [...prev, label],
    );

  // Step 4 — Referral
  const [referral, setReferral] = useState("");

  const saveAndFinish = async () => {
    setSaving(true);
    const db = createClient();

    await Promise.all([
      db.from("profiles").update({
        industry,
        company_size:         companySize,
        company_name:         companyName || null,
        problems_description: goals.join(", ") || null,
        onboarding_complete:  true,
      }).eq("id", userId),

      db.from("client_profiles").upsert({
        client_id:      userId,
        company_name:   companyName || null,
        industry,
        company_size:   companySize || null,
        country:        country || null,
        city:           city || null,
        website:        website || null,
        goals,
        referral_source: referral || null,
        onboarding_done: true,
      }, { onConflict: "client_id" }),
    ]);

    setSaving(false);
    onComplete();
  };

  const firstName = userName?.split(" ")[0] ?? "there";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg-base/95 backdrop-blur-sm p-6">
      <div className="w-full max-w-xl bg-bg-surface border border-bg-border rounded-sm p-8 flex flex-col">
        <ProgressBar step={step} />

        {/* ── Step 1: Welcome ───────────────────────────── */}
        {step === 1 && (
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="size-16 bg-cyan-primary/10 border border-cyan-primary rounded-sm flex items-center justify-center">
              <span className="font-display text-2xl font-black tracking-[0.2em] text-cyan-primary">AI</span>
            </div>
            <div>
              <h2 className="font-display text-3xl font-black text-text-primary tracking-tight">
                Welcome to InAI, {firstName}!
              </h2>
              <p className="font-body text-sm text-text-secondary mt-2">
                Let&apos;s set up your account in 2 minutes so we can personalise your experience.
              </p>
            </div>
            <button
              onClick={() => setStep(2)}
              className="w-full px-6 py-3.5 bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase hover:bg-cyan-primary/90 transition-colors"
            >
              Get Started →
            </button>
          </div>
        )}

        {/* ── Step 2: Business Profile ───────────────────── */}
        {step === 2 && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-display text-2xl font-black text-text-primary">Your business profile</h2>
              <p className="font-body text-sm text-text-secondary mt-1">Tell us a bit about your company.</p>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Company name</label>
              <input
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                placeholder="Acme Inc."
                className="px-3 py-2.5 bg-bg-card border border-bg-border text-text-primary font-body text-sm outline-none focus:border-cyan-primary/50 transition-colors"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Industry</label>
              <div className="grid grid-cols-3 gap-2">
                {INDUSTRIES.map(ind => (
                  <button
                    key={ind}
                    onClick={() => setIndustry(ind)}
                    className={`p-2.5 text-left border font-body text-xs transition-colors ${
                      industry === ind
                        ? "border-cyan-primary text-cyan-primary bg-cyan-primary/5"
                        : "border-bg-border text-text-secondary hover:border-text-muted"
                    }`}
                  >
                    {ind}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Company size</label>
              <div className="flex gap-2">
                {COMPANY_SIZES.map(size => (
                  <button
                    key={size}
                    onClick={() => setCompanySize(size)}
                    className={`flex-1 py-2.5 border font-mono text-xs transition-colors ${
                      companySize === size
                        ? "border-cyan-primary text-cyan-primary bg-cyan-primary/5"
                        : "border-bg-border text-text-secondary hover:border-text-muted"
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Country</label>
                <input
                  value={country}
                  onChange={e => setCountry(e.target.value)}
                  placeholder="Armenia"
                  className="px-3 py-2.5 bg-bg-card border border-bg-border text-text-primary font-body text-sm outline-none focus:border-cyan-primary/50 transition-colors"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">City</label>
                <input
                  value={city}
                  onChange={e => setCity(e.target.value)}
                  placeholder="Yerevan"
                  className="px-3 py-2.5 bg-bg-card border border-bg-border text-text-primary font-body text-sm outline-none focus:border-cyan-primary/50 transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="font-mono text-[9px] tracking-widest text-text-muted uppercase">Website (optional)</label>
              <input
                value={website}
                onChange={e => setWebsite(e.target.value)}
                placeholder="https://yourcompany.com"
                className="px-3 py-2.5 bg-bg-card border border-bg-border text-text-primary font-body text-sm outline-none focus:border-cyan-primary/50 transition-colors"
              />
            </div>

            <div className="flex gap-3 mt-2">
              <button
                onClick={() => setStep(1)}
                className="px-4 py-3 border border-bg-border text-text-secondary font-mono text-xs tracking-widest uppercase hover:border-text-muted transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!industry || !companySize}
                className="flex-1 px-6 py-3 bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-primary/90 transition-colors"
              >
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 3: Goals ─────────────────────────────── */}
        {step === 3 && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-display text-2xl font-black text-text-primary">What are your goals?</h2>
              <p className="font-body text-sm text-text-secondary mt-1">Select everything you want to achieve with InAI.</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {GOALS.map(({ icon, label }) => (
                <button
                  key={label}
                  onClick={() => toggleGoal(label)}
                  className={`p-3 text-left border font-body text-sm transition-colors flex items-start gap-2 ${
                    goals.includes(label)
                      ? "border-cyan-primary text-text-primary bg-cyan-primary/5"
                      : "border-bg-border text-text-secondary hover:border-text-muted"
                  }`}
                >
                  <span className="text-base shrink-0">{icon}</span>
                  <span className="text-xs leading-snug">{label}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-3 mt-2">
              <button
                onClick={() => setStep(2)}
                className="px-4 py-3 border border-bg-border text-text-secondary font-mono text-xs tracking-widest uppercase hover:border-text-muted transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={() => setStep(4)}
                disabled={goals.length === 0}
                className="flex-1 px-6 py-3 bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-primary/90 transition-colors"
              >
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 4: Referral ──────────────────────────── */}
        {step === 4 && (
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="font-display text-2xl font-black text-text-primary">How did you hear about us?</h2>
              <p className="font-body text-sm text-text-secondary mt-1">Helps us reach more businesses like yours.</p>
            </div>

            <div className="flex flex-col gap-2">
              {REFERRAL_SOURCES.map(src => (
                <button
                  key={src}
                  onClick={() => setReferral(src)}
                  className={`p-4 text-left border font-body text-sm transition-colors ${
                    referral === src
                      ? "border-cyan-primary text-cyan-primary bg-cyan-primary/5"
                      : "border-bg-border text-text-secondary hover:border-text-muted"
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>

            <div className="flex gap-3 mt-2">
              <button
                onClick={() => setStep(3)}
                className="px-4 py-3 border border-bg-border text-text-secondary font-mono text-xs tracking-widest uppercase hover:border-text-muted transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={saveAndFinish}
                disabled={!referral || saving}
                className="flex-1 px-6 py-3 bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-primary/90 transition-colors"
              >
                {saving ? "Saving…" : "Finish Setup ✓"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
