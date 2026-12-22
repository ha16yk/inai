"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

const STEPS = [
  { num: "01", title: "Refer a business", desc: "Share your unique referral link or introduce us directly. Your contact books a discovery call." },
  { num: "02", title: "They close a deal",   desc: "When your referral signs a contract with InAi (any tier), you qualify for the reward." },
  { num: "03", title: "You get paid",        desc: "We send your commission within 7 days of payment cleared. No cap, no limits." },
];

const REWARDS = [
  { tier: "Starter",    commission: "10%",   value: "Up to $150",   color: "#34d399" },
  { tier: "Growth",     commission: "10%",   value: "Up to $400",   color: "#00d4d0" },
  { tier: "Enterprise", commission: "8%",    value: "$800+",        color: "#a855f7" },
];

export default function ReferralPage() {
  const { toast } = useToast();
  const [form, setForm]       = useState({ name: "", email: "" });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!form.name || !form.email) return;
    setLoading(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, source: "referral-program", message: "Referral program signup" }),
      });
      const data = await res.json().catch(() => ({})) as { duplicate?: boolean };
      if (res.ok && data.duplicate) {
        toast({ type: "info", title: "Already received", message: "We already have this email. We'll be in touch." });
      } else if (res.ok) {
        setSubmitted(true);
        toast({ type: "success", title: "We'll contact you", message: "Thanks. Someone from InAi will follow up." });
      } else {
        toast({ type: "error", title: "Could not send", message: "Try again in a moment." });
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Navbar />
      <main className="pt-24 pb-32 min-h-screen">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <div className="pt-12 pb-16 flex flex-col items-center text-center gap-4">
            <BracketLabel variant="cyan">Referral Program</BracketLabel>
            <h1 className="font-display text-[clamp(2rem,5vw,4rem)] font-black tracking-tight text-text-primary">
              Refer a Business.<br />
              <span className="text-cyan-primary">Earn 10% Commission.</span>
            </h1>
            <p className="font-body text-sm text-text-secondary leading-relaxed max-w-md">
              Know a business that could use AI? Refer them to InAi and earn
              10% of their contract value — paid in cash, no strings attached.
            </p>
          </div>

          {/* Reward tiers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-16">
            {REWARDS.map(({ tier, commission, value, color }, i) => (
              <motion.div
                key={tier}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
                className="border border-bg-border bg-bg-card p-6 flex flex-col gap-3 relative overflow-hidden"
              >
                <div
                  className="absolute inset-x-0 top-0 h-px"
                  style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
                />
                <span className="font-mono text-[10px] tracking-widest uppercase" style={{ color }}>
                  {tier} Plan
                </span>
                <span className="font-display text-3xl font-black text-text-primary">{commission}</span>
                <span className="font-mono text-xs text-text-muted">commission</span>
                <div className="mt-2 pt-3 border-t border-bg-border">
                  <span className="font-mono text-[10px] text-text-muted tracking-widest">YOU EARN</span>
                  <p className="font-display text-lg font-bold mt-0.5" style={{ color }}>{value}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* How it works */}
          <div className="flex flex-col gap-6 mb-16">
            <BracketLabel variant="default">How It Works</BracketLabel>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {STEPS.map(({ num, title, desc }) => (
                <div key={num} className="flex flex-col gap-3">
                  <span className="font-mono text-[10px] tracking-widest text-cyan-primary">{num}</span>
                  <h3 className="font-display text-sm font-semibold text-text-primary">{title}</h3>
                  <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Sign up form */}
          <div className="border border-bg-border p-8 max-w-lg mx-auto">
            {submitted ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center gap-4 text-center py-4"
              >
                <span className="text-3xl text-cyan-primary">◈</span>
                <h2 className="font-display text-xl font-bold text-text-primary">You&apos;re Registered!</h2>
                <p className="font-body text-sm text-text-secondary leading-relaxed">
                  Check your email within 24 hours for your personal referral link and program details.
                </p>
                <Link href="/solutions">
                  <Button variant="outlined" size="md">Browse Solutions →</Button>
                </Link>
              </motion.div>
            ) : (
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-1">
                  <BracketLabel variant="cyan">Join the Program</BracketLabel>
                  <p className="font-body text-xs text-text-secondary mt-1">
                    Get your unique referral link. No purchase required to join.
                  </p>
                </div>
                <div className="flex flex-col gap-4">
                  {[
                    { key: "name",  label: "Your Name",  type: "text"  },
                    { key: "email", label: "Your Email", type: "email" },
                  ].map(({ key, label, type }) => (
                    <div key={key} className="flex flex-col gap-2">
                      <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{label} *</label>
                      <input
                        type={type}
                        value={form[key as keyof typeof form]}
                        onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value }))}
                        className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors"
                      />
                    </div>
                  ))}
                </div>
                <Button
                  variant="filled"
                  size="md"
                  onClick={submit}
                  disabled={loading || !form.name || !form.email}
                >
                  {loading ? "Signing up..." : "Get My Referral Link →"}
                </Button>
                <p className="font-mono text-[9px] text-text-muted tracking-wide text-center">
                  No spam. Just your link and program updates.
                </p>
              </div>
            )}
          </div>

          {/* Terms note */}
          <div className="mt-8 text-center">
            <p className="font-mono text-[9px] text-text-muted tracking-widest leading-relaxed">
              Commission paid 7 days after client&apos;s first payment clears. No cap on referrals.
              Program terms may change with 30 days notice. Questions: hello@inai.am
            </p>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
