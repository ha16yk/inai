"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

const FloatingOrb = dynamic(
  () => import("@/components/3d/FloatingOrb").then((m) => m.FloatingOrb),
  { ssr: false },
);

// ── Static data ────────────────────────────────────────────────────────────

const WHAT_YOU_GET = [
  "Live demo tailored to your industry",
  "Honest assessment — we'll tell you if AI won't help",
  "Fixed-price quote within 24 hours",
  "Clear deployment roadmap (2–8 weeks)",
  "No commitment required",
] as const;

const PROCESS_STEPS = [
  {
    number: "01",
    label: "Discovery Call",
    desc: "30 minutes. You describe the problem, we ask the right questions and show the closest live demo.",
    time: "Today",
  },
  {
    number: "02",
    label: "Custom Scope",
    desc: "We write a detailed technical scope specific to your stack, data, and workflows.",
    time: "Within 24 h",
  },
  {
    number: "03",
    label: "Fixed Quote",
    desc: "One number. No hourly billing surprises. You see exactly what you're getting and what it costs.",
    time: "Within 48 h",
  },
  {
    number: "04",
    label: "Build & Deploy",
    desc: "We build, test, and hand over a production-ready system. You get the source code.",
    time: "2–8 weeks",
  },
] as const;

const INDUSTRIES = [
  "Retail & E-commerce",
  "Healthcare & Clinics",
  "Finance & Banking",
  "Logistics & Supply Chain",
  "Real Estate",
  "Hospitality & Tourism",
  "Manufacturing",
  "Professional Services",
  "Technology & SaaS",
  "Other",
] as const;

const TEAM_SIZES = ["1–10", "11–50", "51–200", "201–500", "500+"] as const;

// ── Types ──────────────────────────────────────────────────────────────────

interface FormState {
  name: string;
  email: string;
  company: string;
  phone: string;
  industry: string;
  team_size: string;
  message: string;
  website: string; // honeypot
}

type FormErrors = Partial<Record<"name" | "email", string>>;

// ── Page ───────────────────────────────────────────────────────────────────

export default function BookDemoPage() {
  const { toast } = useToast();

  const [form, setForm] = useState<FormState>({
    name: "", email: "", company: "", phone: "",
    industry: "", team_size: "", message: "", website: "",
  });
  const [errors, setErrors]         = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone]             = useState(false);

  function set(key: keyof FormState) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setForm((p) => ({ ...p, [key]: e.target.value }));
      if (key === "name" || key === "email") setErrors((p) => ({ ...p, [key]: undefined }));
    };
  }

  async function submit() {
    const newErrors: FormErrors = {};
    if (!form.name.trim())  newErrors.name  = "Full name is required";
    if (!form.email.trim()) newErrors.email = "Work email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      newErrors.email = "Enter a valid email address";
    if (Object.keys(newErrors).length) { setErrors(newErrors); return; }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name:    form.name,
          email:   form.email,
          company: form.company,
          phone:   form.phone,
          message: [
            form.industry  ? `Industry: ${form.industry}`   : "",
            form.team_size ? `Team size: ${form.team_size}` : "",
            form.message,
          ].filter(Boolean).join("\n\n"),
          website: form.website,
        }),
      });
      if (res.ok) {
        setDone(true);
      } else {
        toast({ type: "error", title: "Something went wrong", message: "Please try again or email us directly." });
      }
    } catch {
      toast({ type: "error", title: "Network error", message: "Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Navbar />
      <main className="pt-24 min-h-screen">

        {/* ── Hero + Form ─────────────────────────────────────────────── */}
        <section className="py-12 md:py-16 px-4 sm:px-6 border-b border-bg-border">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-24 items-start">

            {/* Left — value prop */}
            <div className="flex flex-col gap-10 lg:sticky lg:top-28">
              <div className="flex flex-col gap-5">
                <BracketLabel variant="cyan">Free · 30 Minutes · No Commitment</BracketLabel>
                <h1 className="font-display text-[clamp(2.4rem,4.5vw,4rem)] font-black tracking-tight text-text-primary leading-none">
                  Book Your<br />
                  <span className="text-cyan-primary">Discovery Call.</span>
                </h1>
                <p className="font-body text-sm text-text-secondary leading-relaxed max-w-md">
                  Tell us what you need. We show you a live demo of the closest solution,
                  answer every question, and send you a fixed-price quote within 24 hours.
                </p>
              </div>

              {/* What's included */}
              <div className="flex flex-col gap-3">
                <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                  What you get
                </span>
                <ul className="flex flex-col gap-3">
                  {WHAT_YOU_GET.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="mt-0.5 shrink-0 text-cyan-primary font-mono text-xs">◈</span>
                      <span className="font-body text-sm text-text-secondary leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Orb */}
              <div className="hidden lg:block -ml-4">
                <FloatingOrb size={180} color="#00d4d0" speed={0.7} />
              </div>
            </div>

            {/* Right — form */}
            <div id="demo-form">
              <AnimatePresence mode="wait">
                {done ? (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-10 border border-cyan-primary/30 bg-cyan-primary/5 flex flex-col gap-6"
                  >
                    <span className="font-display text-5xl text-cyan-primary leading-none">◈</span>
                    <div className="flex flex-col gap-2">
                      <h2 className="font-display text-2xl font-black text-text-primary">
                        Request Received
                      </h2>
                      <p className="font-body text-sm text-text-secondary leading-relaxed">
                        We&apos;ll reach out to{" "}
                        <span className="text-text-primary font-medium">{form.email}</span>{" "}
                        within a few hours to confirm your slot.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 pt-4 border-t border-bg-border">
                      <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                        While you wait
                      </span>
                      <Link
                        href="/solutions"
                        className="font-mono text-xs text-cyan-primary hover:text-text-primary tracking-widest uppercase transition-colors"
                      >
                        Browse all 73 solutions →
                      </Link>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="form"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex flex-col gap-6"
                  >
                    {/* Name + Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <Field label="Full Name" required error={errors.name}>
                        <input
                          type="text"
                          value={form.name}
                          onChange={set("name")}
                          placeholder="Aram Petrosyan"
                          className={inputCls(!!errors.name)}
                        />
                      </Field>
                      <Field label="Work Email" required error={errors.email}>
                        <input
                          type="email"
                          value={form.email}
                          onChange={set("email")}
                          placeholder="aram@company.com"
                          className={inputCls(!!errors.email)}
                        />
                      </Field>
                    </div>

                    {/* Company + Phone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <Field label="Company Name">
                        <input
                          type="text"
                          value={form.company}
                          onChange={set("company")}
                          placeholder="Acme LLC"
                          className={inputCls(false)}
                        />
                      </Field>
                      <Field label="Phone">
                        <input
                          type="tel"
                          value={form.phone}
                          onChange={set("phone")}
                          placeholder="+374 99 000 000"
                          className={inputCls(false)}
                        />
                      </Field>
                    </div>

                    {/* Industry + Team size */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                      <Field label="Industry">
                        <select
                          value={form.industry}
                          onChange={set("industry")}
                          className={inputCls(false) + " cursor-pointer"}
                        >
                          <option value="">Select industry…</option>
                          {INDUSTRIES.map((ind) => (
                            <option key={ind} value={ind}>{ind}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Team Size">
                        <select
                          value={form.team_size}
                          onChange={set("team_size")}
                          className={inputCls(false) + " cursor-pointer"}
                        >
                          <option value="">Select size…</option>
                          {TEAM_SIZES.map((s) => (
                            <option key={s} value={s}>{s} people</option>
                          ))}
                        </select>
                      </Field>
                    </div>

                    {/* Challenge */}
                    <Field label="What's your biggest operational challenge?">
                      <textarea
                        value={form.message}
                        onChange={set("message")}
                        rows={5}
                        placeholder="e.g. We spend 3 hours a day manually entering invoice data and our team keeps making mistakes that cost us money..."
                        className={inputCls(false) + " resize-none"}
                      />
                    </Field>

                    {/* Honeypot */}
                    <input
                      type="text"
                      value={form.website}
                      onChange={set("website")}
                      tabIndex={-1}
                      aria-hidden
                      className="hidden"
                      autoComplete="off"
                    />

                    <div className="flex flex-col gap-3 pt-2">
                      <Button
                        variant="filled"
                        size="lg"
                        onClick={submit}
                        disabled={submitting || !form.name || !form.email}
                        loading={submitting}
                        className="w-full"
                      >
                        Book My Free Demo →
                      </Button>
                      <p className="font-mono text-[10px] text-text-muted text-center tracking-wide">
                        Typically respond within a few hours · No spam · Cancel any time
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* ── Process ─────────────────────────────────────────────────── */}
        <section className="py-12 md:py-20 px-4 sm:px-6 border-b border-bg-border">
          <div className="max-w-7xl mx-auto flex flex-col gap-10 md:gap-12">
            <div className="flex flex-col gap-3">
              <BracketLabel variant="default">What happens next</BracketLabel>
              <h2 className="font-display text-[clamp(1.6rem,3vw,2.4rem)] font-black tracking-tight text-text-primary">
                From Call to Live in Weeks
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-bg-border">
              {PROCESS_STEPS.map(({ number, label, desc, time }) => (
                <div
                  key={number}
                  className="bg-bg-base p-8 flex flex-col gap-5 group hover:bg-bg-card transition-colors duration-200"
                >
                  <div className="flex items-start justify-between">
                    <span className="font-mono text-3xl font-black text-bg-border group-hover:text-cyan-primary/20 transition-colors duration-300 select-none tabular-nums">
                      {number}
                    </span>
                    <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase border border-bg-border px-2 py-0.5 shrink-0">
                      {time}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-base font-bold text-text-primary">{label}</h3>
                    <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

      </main>
      <Footer />
    </>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

function inputCls(hasError: boolean) {
  return [
    "w-full bg-bg-card border outline-none px-4 py-2.5 min-h-[44px]",
    "font-body text-base text-text-primary placeholder:text-text-muted",
    "transition-colors duration-200",
    hasError
      ? "border-red-500/60 focus:border-red-500"
      : "border-bg-border focus:border-cyan-primary/50",
  ].join(" ");
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
        {label}
        {required && <span className="text-cyan-primary ml-0.5">*</span>}
      </label>
      {children}
      {error && <span className="font-mono text-[10px] text-red-400">{error}</span>}
    </div>
  );
}
