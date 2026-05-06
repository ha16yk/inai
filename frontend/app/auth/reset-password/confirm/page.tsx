"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

export default function ResetPasswordConfirmPage() {
  const t = useT();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function update() {
    setError("");
    if (password.length < 8) {
      setError(t("auth.errors.passwordTooShort"));
      return;
    }
    if (password !== confirm) {
      setError(t("auth.errors.passwordsNoMatch"));
      return;
    }
    setLoading(true);
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (err) {
      setError(err.message);
    } else {
      router.push("/dashboard");
    }
  }

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center px-6">
      <div className="w-full max-w-sm flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <BracketLabel variant="default">{t("auth.resetPassword.title")}</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
            {t("auth.resetPassword.confirm.title")}
          </h1>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              {t("auth.resetPassword.confirm.newPassword")}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void update(); }}
              placeholder={t("auth.resetPassword.confirm.placeholder")}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              {t("auth.resetPassword.confirm.confirmPassword")}
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void update(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors duration-200"
            />
          </div>

          {error && (
            <p className="font-mono text-[10px] text-red-400 tracking-wide">{error}</p>
          )}

          <Button variant="filled" size="md" onClick={update} disabled={loading}>
            {loading ? t("auth.resetPassword.confirm.updating") : t("auth.resetPassword.confirm.submit")}
          </Button>
        </div>
      </div>
    </div>
  );
}
