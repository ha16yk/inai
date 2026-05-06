"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { useT } from "@/lib/i18n";

export default function SignUpPage() {
  const t         = useT();
  const [fullName, setFullName] = useState("");
  const [email,    setEmail]    = useState("");
  const [phone,    setPhone]    = useState("");
  const [password, setPassword] = useState("");
  const [confirm,  setConfirm]  = useState("");
  const [error,    setError]    = useState("");
  const [loading,  setLoading]  = useState(false);
  const [sent,     setSent]     = useState(false);

  async function signUp() {
    setError("");
    if (!fullName.trim()) { setError(t("auth.errors.fullNameRequired")); return; }
    if (password.length < 8) { setError(t("auth.errors.passwordTooShort")); return; }
    if (password !== confirm) { setError(t("auth.errors.passwordsNoMatch")); return; }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setError(t("auth.errors.notConfigured"));
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      );
      const metadata: Record<string, string> = { full_name: fullName.trim() };
      if (phone.trim()) metadata.phone = phone.trim();
      const { error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (err) {
        setError(err.message);
      } else {
        setSent(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("auth.errors.networkError"));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="min-h-screen bg-bg-base flex items-center justify-center px-6">
        <div className="w-full max-w-sm flex flex-col gap-6">
          <Link href="/" className="font-display text-xl font-black tracking-[0.25em] text-text-primary uppercase hover:text-cyan-primary transition-colors duration-200">INAI</Link>
          <BracketLabel variant="cyan">{t("auth.signUp.emailSent")}</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">{t("auth.signUp.checkInbox")}</h1>
          <p className="font-body text-sm text-text-secondary leading-relaxed">
            {t("auth.signUp.sentTo")}{" "}
            <span className="text-text-primary">{email}</span>. {t("auth.signUp.clickToActivate")}
          </p>
          <p className="font-mono text-[10px] text-text-muted tracking-widest">
            {t("auth.signUp.alreadyConfirmed")}{" "}
            <Link href="/auth/signin" className="text-cyan-primary hover:underline">{t("auth.signUp.signIn")}</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center px-6">
      <div className="w-full max-w-sm flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Link href="/" className="font-display text-xl font-black tracking-[0.25em] text-text-primary uppercase hover:text-cyan-primary transition-colors duration-200">INAI</Link>
          <BracketLabel variant="default">{t("auth.portal")}</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">{t("auth.signUp.title")}</h1>
        </div>

        <OAuthButtons redirectTo="/dashboard" />

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("auth.signUp.fullName")}</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              placeholder={t("auth.signUp.fullNamePlaceholder")}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("auth.email")}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              {t("auth.signUp.phone")} <span className="text-text-muted normal-case">{t("common.optional")}</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              placeholder={t("auth.signUp.phonePlaceholder")}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("auth.signUp.passwordLabel")}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              placeholder={t("auth.signUp.passwordPlaceholder")}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">{t("auth.signUp.confirmPassword")}</label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors duration-200"
            />
          </div>

          {error && <p className="font-mono text-[10px] text-red-400 tracking-wide">{error}</p>}

          <Button variant="filled" size="md" onClick={signUp} disabled={loading}>
            {loading ? t("auth.signUp.creating") : t("auth.signUp.submit")}
          </Button>
        </div>

        <p className="font-mono text-[10px] text-text-muted tracking-widest text-center">
          {t("auth.signUp.alreadyHave")}{" "}
          <Link href="/auth/signin" className="text-cyan-primary hover:underline">{t("auth.signUp.signIn")}</Link>
        </p>
      </div>
    </div>
  );
}
