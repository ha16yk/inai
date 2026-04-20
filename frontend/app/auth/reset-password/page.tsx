"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function reset() {
    setError("");
    setLoading(true);
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password/confirm`,
    });
    setLoading(false);
    if (err) {
      setError(err.message);
    } else {
      setSent(true);
    }
  }

  if (sent) {
    return (
      <div className="min-h-screen bg-bg-base flex items-center justify-center px-6">
        <div className="w-full max-w-sm flex flex-col gap-6">
          <Link
            href="/"
            className="font-display text-xl font-black tracking-[0.25em] text-text-primary uppercase hover:text-cyan-primary transition-colors duration-200"
          >
            INAI
          </Link>
          <BracketLabel variant="cyan">Check Email</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
            Reset link sent
          </h1>
          <p className="font-body text-sm text-text-secondary leading-relaxed">
            We sent a password reset link to{" "}
            <span className="text-text-primary">{email}</span>.
          </p>
          <Link
            href="/auth/signin"
            className="font-mono text-[10px] text-cyan-primary tracking-widest hover:underline"
          >
            ← Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center px-6">
      <div className="w-full max-w-sm flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Link
            href="/"
            className="font-display text-xl font-black tracking-[0.25em] text-text-primary uppercase hover:text-cyan-primary transition-colors duration-200"
          >
            INAI
          </Link>
          <BracketLabel variant="default">Account Recovery</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
            Reset Password
          </h1>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void reset(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors duration-200"
            />
          </div>

          {error && (
            <p className="font-mono text-[10px] text-red-400 tracking-wide">{error}</p>
          )}

          <Button variant="filled" size="md" onClick={reset} disabled={loading}>
            {loading ? "Sending..." : "Send Reset Link →"}
          </Button>
        </div>

        <Link
          href="/auth/signin"
          className="font-mono text-[10px] text-text-muted tracking-widest text-center hover:text-text-primary transition-colors"
        >
          ← Back to sign in
        </Link>
      </div>
    </div>
  );
}
