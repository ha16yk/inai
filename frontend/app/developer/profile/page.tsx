"use client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useAuth } from "@/lib/hooks/useAuth";

interface Profile {
  full_name: string | null;
  company_name: string | null;
  phone: string | null;
  industry: string | null;
}

export default function DeveloperProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile>({ full_name: null, company_name: null, phone: null, industry: null });
  const [loading, setLoading]   = useState(true);
  const [saving,  setSaving]    = useState(false);
  const [saved,   setSaved]     = useState(false);
  const [error,   setError]     = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/clients/me")
      .then(r => r.json())
      .then((d: Profile) => {
        setProfile({
          full_name:    d.full_name    ?? "",
          company_name: d.company_name ?? "",
          phone:        d.phone        ?? "",
          industry:     d.industry     ?? "",
        });
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function save() {
    setSaving(true); setError(null); setSaved(false);
    const r = await fetch("/api/clients/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    });
    if (r.ok) { setSaved(true); setTimeout(() => setSaved(false), 3000); }
    else { const d = await r.json() as { detail?: string }; setError(d.detail ?? "Failed to save"); }
    setSaving(false);
  }

  return (
    <div className="p-8 max-w-2xl">
      <div className="pt-2 pb-8">
        <BracketLabel variant="cyan">Account</BracketLabel>
        <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">Profile</h1>
      </div>

      {loading ? (
        <div className="flex flex-col gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 bg-bg-card border border-bg-border animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Email (read-only) */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">Email</label>
            <div className="bg-bg-card border border-bg-border px-4 py-3 font-body text-sm text-text-muted">
              {user?.email ?? "—"}
            </div>
          </div>

          {/* Role (read-only) */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">Role</label>
            <div className="bg-bg-card border border-bg-border px-4 py-3 font-mono text-sm text-violet-400">
              Developer
            </div>
          </div>

          {/* Editable fields */}
          {([
            { key: "full_name",    label: "Full Name",    type: "text",  placeholder: "Your full name" },
            { key: "phone",        label: "Phone",        type: "tel",   placeholder: "+1 555 000 0000" },
            { key: "company_name", label: "Company",      type: "text",  placeholder: "Optional" },
            { key: "industry",     label: "Specialty",    type: "text",  placeholder: "e.g. Full-stack, AI, Mobile…" },
          ] as const).map(({ key, label, type, placeholder }) => (
            <div key={key} className="flex flex-col gap-1.5">
              <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{label}</label>
              <input
                type={type}
                value={(profile[key] as string) ?? ""}
                onChange={e => setProfile(p => ({ ...p, [key]: e.target.value }))}
                placeholder={placeholder}
                className="bg-bg-card border border-bg-border px-4 py-3 font-body text-sm text-text-primary focus:outline-none focus:border-violet-400/60 placeholder:text-text-muted"
              />
            </div>
          ))}

          {error && (
            <p className="font-mono text-xs text-red-400">{error}</p>
          )}

          <button
            onClick={() => void save()}
            disabled={saving}
            className="self-start font-mono text-[10px] uppercase tracking-widest px-6 py-3 bg-violet-400 text-bg-base hover:bg-violet-300 transition-colors disabled:opacity-40 mt-2"
          >
            {saving ? "Saving…" : saved ? "Saved ✓" : "Save Changes"}
          </button>
        </div>
      )}
    </div>
  );
}
