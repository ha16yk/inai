"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";

interface OAuthButtonsProps {
  redirectTo?: string;
}

export function OAuthButtons({ redirectTo = "/dashboard" }: OAuthButtonsProps) {
  const [loadingProvider, setLoadingProvider] = useState<"google" | "facebook" | null>(null);

  async function signInWith(provider: "google" | "facebook") {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
    setLoadingProvider(provider);
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
    await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      },
    });
    // Page redirects — no need to setLoading(false)
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Divider */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-bg-border" />
        <span className="font-mono text-[9px] text-text-muted tracking-widest uppercase">or continue with</span>
        <div className="flex-1 h-px bg-bg-border" />
      </div>

      {/* Google */}
      <button
        onClick={() => signInWith("google")}
        disabled={loadingProvider !== null}
        className="flex items-center justify-center gap-3 w-full px-4 py-2.5 bg-bg-card border border-bg-border hover:border-text-muted/40 transition-colors font-body text-sm text-text-primary disabled:opacity-60"
      >
        {loadingProvider === "google" ? (
          <span className="w-4 h-4 border-2 border-text-muted border-t-transparent rounded-full animate-spin" />
        ) : (
          <GoogleIcon />
        )}
        Continue with Google
      </button>

      {/* Facebook */}
      <button
        onClick={() => signInWith("facebook")}
        disabled={loadingProvider !== null}
        className="flex items-center justify-center gap-3 w-full px-4 py-2.5 bg-bg-card border border-bg-border hover:border-text-muted/40 transition-colors font-body text-sm text-text-primary disabled:opacity-60"
      >
        {loadingProvider === "facebook" ? (
          <span className="w-4 h-4 border-2 border-text-muted border-t-transparent rounded-full animate-spin" />
        ) : (
          <FacebookIcon />
        )}
        Continue with Facebook
      </button>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853" />
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M18 9a9 9 0 1 0-10.406 8.892V11.601H5.31V9h2.284V7.017c0-2.255 1.343-3.502 3.4-3.502.985 0 2.015.176 2.015.176v2.215h-1.135c-1.118 0-1.467.694-1.467 1.405V9h2.496l-.399 2.601h-2.097v6.291A9.003 9.003 0 0 0 18 9z" fill="#1877F2" />
    </svg>
  );
}
