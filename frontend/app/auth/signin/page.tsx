"use client";

import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { OAuthButtons } from "@/components/auth/OAuthButtons";

const ALLOWED_NEXT_PREFIXES = ["/dashboard", "/developer", "/admin", "/solutions", "/"];

function sanitizeNext(raw: string | null): string {
  if (!raw) return "/dashboard";
  // Reject absolute URLs, protocol-relative, and paths with colons
  if (raw.startsWith("//") || raw.includes(":") || !raw.startsWith("/")) return "/dashboard";
  const allowed = ALLOWED_NEXT_PREFIXES.some((p) => raw === p || raw.startsWith(p + "/") || raw.startsWith(p + "?"));
  return allowed ? raw : "/dashboard";
}

function SignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = sanitizeNext(searchParams.get("next"));
  const callbackError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(
    callbackError === "verification_failed" ? "Email verification failed. Please try again." : "",
  );
  const [loading, setLoading] = useState(false);

  async function signIn() {
    setError("");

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
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) {
        setError(err.message);
      } else {
        router.push(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error. Check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center px-6">
      <div className="w-full max-w-sm flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Link href="/" className="font-display text-xl font-black tracking-[0.25em] text-text-primary uppercase hover:text-cyan-primary transition-colors duration-200">
            INAI
          </Link>
          <BracketLabel variant="default">Client Portal</BracketLabel>
          <h1 className="font-display text-2xl font-black text-text-primary tracking-tight">Sign In</h1>
        </div>

        {/* OAuth providers */}
        <OAuthButtons redirectTo={next} />

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signIn(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors"
            />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="font-mono text-[10px] tracking-widest text-text-muted uppercase">Password</label>
              <Link href="/auth/reset-password" className="font-mono text-[10px] text-text-muted hover:text-cyan-primary transition-colors tracking-wide">
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void signIn(); }}
              className="bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-4 py-2.5 font-body text-sm text-text-primary transition-colors"
            />
          </div>

          {error && (
            <p className="font-mono text-[10px] text-red-400 tracking-wide">{error}</p>
          )}

          <Button variant="filled" size="md" onClick={signIn} disabled={loading}>
            {loading ? "Signing in..." : "Sign In →"}
          </Button>
        </div>

        <p className="font-mono text-[10px] text-text-muted tracking-widest text-center">
          No account?{" "}
          <Link href="/auth/signup" className="text-cyan-primary hover:underline">Create one</Link>
          {" "}or{" "}
          <Link href="/book-demo" className="text-cyan-primary hover:underline">book a demo</Link>.
        </p>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInContent />
    </Suspense>
  );
}
