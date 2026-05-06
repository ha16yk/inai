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
import { useT } from "@/lib/i18n/context";

const FloatingOrb = dynamic(
  () => import("@/components/3d/FloatingOrb").then((m) => m.FloatingOrb),
  { ssr: false },
);

// ── Static data ────────────────────────────────────────────────────────────

const PROCESS_TIMES = ["Today", "Within 24 h", "Within 48 h", "2–8 weeks"];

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
  const t = useT();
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
    if (!form.name.trim())  newErrors.name  = t("bookDemo.form.errors.nameRequired");
    if (!form.email.trim()) newErrors.email = t("bookDemo.form.errors.emailRequired");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      newErrors.email = t("bookDemo.form.errors.emailInvalid");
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
        toast({ type: "error", title: t("bookDemo.form.submitError.title"), message: t("bookDemo.form.submitError.message") });
      }
    } catch {
      toast({ type: "error", title: t("bookDemo.form.networkError.title"), message: t("bookDemo.form.networkError.message") });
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
                <BracketLabel variant="cyan">{t("bookDemo.badge")}</BracketLabel>
                <h1 className="font-display text-[clamp(2.4rem,4.5vw,4rem)] font-black tracking-tight text-text-primary leading-none">
                  {t("bookDemo.headline")}<br />
                  <span className="text-cyan-primary">{t("bookDemo.headlineAccent")}</span>
                </h1>
                <p className="font-body text-sm text-text-secondary leading-relaxed max-w-md">
                  {t("bookDemo.sub")}
                </p>
              </div>

              {/* What's included */}
              <div className="flex flex-col gap-3">
                <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                  {t("bookDemo.form.whatYouGet")}
                </span>
                <ul className="flex flex-col gap-3">
                  {[0, 1, 2, 3].map((i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="mt-0.5 shrink-0 text-cyan-primary font-mono text-xs">◈</span>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-body text-sm text-text-secondary leading-snug">
                          {t(`bookDemo.valueProps.${i}.label`)}
                        </span>
                        <span className="font-mono text-[9px] text-text-muted">
                          {t(`bookDemo.valueProps.${i}.sub`)}
                        </span>
                      </div>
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
                        {t("bookDemo.success.headline")}
                      </h2>
                      <p className="font-body text-sm text-text-secondary leading-relaxed">
                        {t("bookDemo.success.sub")}{" "}
                        <span className="text-text-primary font-medium">{form.email}</span>
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 pt-4 border-t border-bg-border">
                      <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                        {t("bookDemo.success.checkEmail")}
                      </span>
                      <Link
                        href="/solutions"
                        className="font-mono text-xs text-cyan-primary hover:text-text-primary tracking-widest uppercase transition-colors"
                      >
                        {t("bookDemo.success.browseSolutions")} →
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
                      <Field label={t("bookDemo.form.fullName")} required error={errors.name}>
                        <input
                          type="text"
                          value={form.name}
                          onChange={set("name")}
                          placeholder="Aram Petrosyan"
                          className={inputCls(!!errors.name)}
                        />
                      </Field>
                      <Field label={t("bookDemo.form.workEmail")} required error={errors.email}>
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
                      <Field label={t("bookDemo.form.company")}>
                        <input
                          type="text"
                          value={form.company}
                          onChange={set("company")}
                          placeholder="Acme LLC"
                          className={inputCls(false)}
                        />
                      </Field>
                      <Field label={t("bookDemo.form.phone")}>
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
                      <Field label={t("bookDemo.form.industry")}>
                        <select
                          value={form.industry}
                          onChange={set("industry")}
                          className={inputCls(false) + " cursor-pointer"}
                        >
                          <option value="">{t("bookDemo.form.industryPlaceholder")}</option>
                          {INDUSTRIES.map((ind) => (
                            <option key={ind} value={ind}>{ind}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label={t("bookDemo.form.teamSize")}>
                        <select
                          value={form.team_size}
                          onChange={set("team_size")}
                          className={inputCls(false) + " cursor-pointer"}
                        >
                          <option value="">{t("bookDemo.form.teamSizePlaceholder")}</option>
                          {TEAM_SIZES.map((s) => (
                            <option key={s} value={s}>{s} {t("bookDemo.form.peopleSuffix")}</option>
                          ))}
                        </select>
                      </Field>
                    </div>

                    {/* Challenge */}
                    <Field label={t("bookDemo.form.challenge")}>
                      <textarea
                        value={form.message}
                        onChange={set("message")}
                        rows={5}
                        placeholder={t("bookDemo.form.challengePlaceholder")}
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
                        {submitting ? t("bookDemo.form.submitting") : t("bookDemo.form.submit")}
                      </Button>
                      <p className="font-mono text-[10px] text-text-muted text-center tracking-wide">
                        {t("bookDemo.form.disclaimer")}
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
              <BracketLabel variant="default">{t("bookDemo.process.badge")}</BracketLabel>
              <h2 className="font-display text-[clamp(1.6rem,3vw,2.4rem)] font-black tracking-tight text-text-primary">
                {t("bookDemo.process.headline")}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-bg-border">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="bg-bg-base p-8 flex flex-col gap-5 group hover:bg-bg-card transition-colors duration-200"
                >
                  <div className="flex items-start justify-between">
                    <span className="font-mono text-3xl font-black text-bg-border group-hover:text-cyan-primary/20 transition-colors duration-300 select-none tabular-nums">
                      {t(`bookDemo.process.steps.${i}.step`)}
                    </span>
                    <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase border border-bg-border px-2 py-0.5 shrink-0">
                      {PROCESS_TIMES[i]}
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-base font-bold text-text-primary">
                      {t(`bookDemo.process.steps.${i}.label`)}
                    </h3>
                    <p className="font-body text-xs text-text-secondary leading-relaxed">
                      {t(`bookDemo.process.steps.${i}.desc`)}
                    </p>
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
