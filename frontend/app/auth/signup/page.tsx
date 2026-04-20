"use client";

import { useState } from "react";
import Link from "next/link";
import { createBrowserClient } from "@supabase/ssr";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { OAuthButtons } from "@/components/auth/OAuthButtons";

export default function SignUpPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function signUp() {
    setError("");

    if (!fullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      setError("App is not configured. Check your .env.local file.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      );
      const { error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (err) {
        setError(err.message);
      } else {
        setSent(true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error. Check your connection.");
    } finally {
      setLoading(false);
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
          <BracketLabel variant="cyan">Email Sent</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
            Check your inbox
          </h1>
          <p className="font-body text-sm text-text-secondary leading-relaxed">
            We sent a confirmation link to{" "}
            <span className="text-text-primary">{email}</span>. Click it to
            activate your account.
          </p>
          <p className="font-mono text-[10px] text-text-muted tracking-widest">
            Already confirmed?{" "}
            <Link href="/auth/signin" className="text-cyan-primary hover:underline">
              Sign in
            </Link>
          </p>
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
          <BracketLabel variant="default">Client Portal</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">
            Create Account
          </h1>
        </div>

        {/* OAuth providers */}
        <OAuthButtons redirectTo="/dashboard" />

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              placeholder="Your full name"
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              Email
            </label>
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
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              placeholder="Min. 8 characters"
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary placeholder:text-text-muted transition-colors duration-200"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
              Confirm Password
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signUp(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors duration-200"
            />
          </div>

          {error && (
            <p className="font-mono text-[10px] text-red-400 tracking-wide">{error}</p>
          )}

          <Button variant="filled" size="md" onClick={signUp} disabled={loading}>
            {loading ? "Creating account..." : "Create Account →"}
          </Button>
        </div>

        <p className="font-mono text-[10px] text-text-muted tracking-widest text-center">
          Already have an account?{" "}
          <Link href="/auth/signin" className="text-cyan-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
