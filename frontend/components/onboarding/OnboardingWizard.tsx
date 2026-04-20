"use client";

/**
 * OnboardingWizard — shown to new users on first dashboard visit.
 *
 * Step 1: Industry + company size
 * Step 2: Primary challenge
 * Step 3: Done — explore solutions or book a call
 *
 * On completion sets profiles.onboarding_complete = true.
 */

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

interface Props {
  userId: string;
  onComplete: () => void;
}

const INDUSTRIES = [
  "Retail & E-commerce",
  "Manufacturing",
  "Healthcare",
  "Finance & Banking",
  "Logistics & Supply Chain",
  "Real Estate",
  "Hospitality",
  "Education",
  "Other",
];

const COMPANY_SIZES = ["1–10", "11–50", "51–200", "201–1000", "1000+"];

const CHALLENGES = [
  "Automate repetitive manual tasks",
  "Improve customer support quality",
  "Generate better sales leads",
  "Analyse data faster",
  "Reduce operational costs",
  "Monitor quality / compliance",
  "Other",
];

export function OnboardingWizard({ userId, onComplete }: Props) {
  const [step, setStep] = useState(1);
  const [industry, setIndustry] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [challenge, setChallenge] = useState("");
  const [saving, setSaving] = useState(false);

  const supabase = createClient();

  const saveAndFinish = async () => {
    setSaving(true);
    await supabase.from("profiles").update({
      industry,
      company_size: companySize,
      problems_description: challenge,
      onboarding_complete: true,
    }).eq("id", userId);
    setSaving(false);
    onComplete();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-bg-base p-6">
      <div className="w-full max-w-lg flex flex-col gap-8">
        {/* Progress */}
        <div className="flex items-center gap-2">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`size-6 rounded-full flex items-center justify-center text-[10px] font-mono font-bold border
                  ${step >= s
                    ? "bg-cyan-primary border-cyan-primary text-bg-base"
                    : "border-bg-border text-text-muted"
                  }`}
              >
                {s}
              </div>
              {s < 3 && (
                <div className={`h-px w-12 ${step > s ? "bg-cyan-primary" : "bg-bg-border"}`} />
              )}
            </div>
          ))}
        </div>

        {/* Step 1 — Industry + size */}
        {step === 1 && (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="font-display text-2xl font-black text-text-primary">
                Tell us about your business
              </h2>
              <p className="font-body text-sm text-text-secondary mt-1">
                This helps us recommend the right AI solutions for you.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                Industry
              </label>
              <div className="grid grid-cols-2 gap-2">
                {INDUSTRIES.map((ind) => (
                  <button
                    key={ind}
                    onClick={() => setIndustry(ind)}
                    className={`p-3 text-left border font-body text-sm transition-colors
                      ${industry === ind
                        ? "border-cyan-primary text-cyan-primary bg-cyan-primary/5"
                        : "border-bg-border text-text-secondary hover:border-text-muted"
                      }`}
                  >
                    {ind}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                Company size
              </label>
              <div className="flex gap-2 flex-wrap">
                {COMPANY_SIZES.map((size) => (
                  <button
                    key={size}
                    onClick={() => setCompanySize(size)}
                    className={`px-4 py-2 border font-mono text-xs transition-colors
                      ${companySize === size
                        ? "border-cyan-primary text-cyan-primary bg-cyan-primary/5"
                        : "border-bg-border text-text-secondary hover:border-text-muted"
                      }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() => setStep(2)}
              disabled={!industry || !companySize}
              className="px-6 py-3 bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-primary/90 transition-colors"
            >
              Continue →
            </button>
          </div>
        )}

        {/* Step 2 — Primary challenge */}
        {step === 2 && (
          <div className="flex flex-col gap-6">
            <div>
              <h2 className="font-display text-2xl font-black text-text-primary">
                What&apos;s your main challenge?
              </h2>
              <p className="font-body text-sm text-text-secondary mt-1">
                Select the area where AI can help most right now.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              {CHALLENGES.map((c) => (
                <button
                  key={c}
                  onClick={() => setChallenge(c)}
                  className={`p-4 text-left border font-body text-sm transition-colors
                    ${challenge === c
                      ? "border-cyan-primary text-cyan-primary bg-cyan-primary/5"
                      : "border-bg-border text-text-secondary hover:border-text-muted"
                    }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep(1)}
                className="px-4 py-3 border border-bg-border text-text-secondary font-mono text-xs tracking-widest uppercase hover:border-text-muted transition-colors"
              >
                ← Back
              </button>
              <button
                onClick={() => setStep(3)}
                disabled={!challenge}
                className="flex-1 px-6 py-3 bg-cyan-primary text-bg-base font-mono text-xs font-bold tracking-widest uppercase disabled:opacity-40 disabled:cursor-not-allowed hover:bg-cyan-primary/90 transition-colors"
              >
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* Step 3 — Done */}
        {step === 3 && (
          <div className="flex flex-col gap-6">
            <div>
              <div className="size-12 rounded-full bg-cyan-primary/10 border border-cyan-primary flex items-center justify-center mb-4">
                <span className="text-cyan-primary text-xl">✓</span>
              </div>
              <h2 className="font-display text-2xl font-black text-text-primary">
                You&apos;re all set
              </h2>
              <p className="font-body text-sm text-text-secondary mt-1">
                We&apos;ve personalised your experience. What would you like to do first?
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <Link
                href="/solutions"
                onClick={saveAndFinish}
                className="p-4 border border-bg-border hover:border-cyan-primary transition-colors flex items-center justify-between group"
              >
                <div>
                  <div className="font-body text-sm text-text-primary font-medium">
                    Explore AI solutions
                  </div>
                  <div className="font-body text-xs text-text-muted mt-0.5">
                    Browse solutions matched to your industry
                  </div>
                </div>
                <span className="text-text-muted group-hover:text-cyan-primary transition-colors">→</span>
              </Link>

              <Link
                href="/book-demo"
                onClick={saveAndFinish}
                className="p-4 border border-cyan-primary bg-cyan-primary/5 hover:bg-cyan-primary/10 transition-colors flex items-center justify-between group"
              >
                <div>
                  <div className="font-body text-sm text-cyan-primary font-medium">
                    Book a free discovery call
                  </div>
                  <div className="font-body text-xs text-text-muted mt-0.5">
                    Get a custom proposal within 24 hours
                  </div>
                </div>
                <span className="text-cyan-primary">→</span>
              </Link>
            </div>

            <button
              onClick={saveAndFinish}
              disabled={saving}
              className="text-text-muted font-mono text-[10px] tracking-widest uppercase hover:text-text-secondary transition-colors"
            >
              {saving ? "Saving..." : "Skip for now"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
