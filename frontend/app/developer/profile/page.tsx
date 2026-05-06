"use client";

import { useEffect, useState } from "react";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";

interface Profile {
  full_name: string | null;
  company_name: string | null;
  phone: string | null;
  industry: string | null;
}

export default function DeveloperProfilePage() {
  const { user } = useAuth();
  const t = useT();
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
    else { const d = await r.json() as { detail?: string }; setError(d.detail ?? t("developer.profile.saveFailed")); }
    setSaving(false);
  }

  const editFields = [
    { key: "full_name",    label: t("developer.profile.fields.fullName"),  type: "text", placeholder: t("developer.profile.placeholders.fullName") },
    { key: "phone",        label: t("developer.profile.fields.phone"),     type: "tel",  placeholder: t("developer.profile.placeholders.phone") },
    { key: "company_name", label: t("developer.profile.fields.company"),   type: "text", placeholder: t("developer.profile.placeholders.company") },
    { key: "industry",     label: t("developer.profile.fields.specialty"), type: "text", placeholder: t("developer.profile.placeholders.specialty") },
  ] as const;

  return (
    <div className="p-8 max-w-2xl">
      <div className="pt-2 pb-8">
        <BracketLabel variant="cyan">{t("developer.profile.badge")}</BracketLabel>
        <h1 className="font-display text-3xl font-black text-text-primary tracking-tight mt-2">{t("developer.profile.heading")}</h1>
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
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("developer.profile.email")}</label>
            <div className="bg-bg-card border border-bg-border px-4 py-3 font-body text-sm text-text-muted">
              {user?.email ?? "—"}
            </div>
          </div>

          {/* Role (read-only) */}
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("developer.profile.role")}</label>
            <div className="bg-bg-card border border-bg-border px-4 py-3 font-mono text-sm text-violet-400">
              {t("developer.profile.roleValue")}
            </div>
          </div>

          {/* Editable fields */}
          {editFields.map(({ key, label, type, placeholder }) => (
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
            {saving ? t("developer.profile.saving") : saved ? t("developer.profile.saved") : t("developer.profile.save")}
          </button>
        </div>
      )}
    </div>
  );
}
