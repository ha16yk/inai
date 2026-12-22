"use client";
import { createClient } from "@/lib/supabase/client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/hooks/useAuth";
import { apiFetch } from "@/lib/api/client";
import { useT } from "@/lib/i18n";

interface Profile {
  full_name:    string;
  company_name: string;
  industry:     string;
  phone:        string;
  role:         string;
}

const EMPTY: Profile = { full_name: "", company_name: "", industry: "", phone: "", role: "client" };

function getSupabase() {
  return createClient();
}

// ── small sub-components ──────────────────────────────────────────────────────

function InfoRow({ label, value, empty = "—" }: { label: string; value: string; empty?: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 py-3.5 border-b border-bg-border last:border-0">
      <span className="font-mono text-[10px] text-text-muted uppercase tracking-widest sm:w-28 shrink-0 sm:pt-0.5">
        {label}
      </span>
      <span className={`font-body text-sm flex-1 break-words ${value ? "text-text-primary" : "text-text-muted italic"}`}>
        {value || empty}
      </span>
    </div>
  );
}

function Badge({ role }: { role: string }) {
  const styles: Record<string, string> = {
    admin:     "border-orange-400/40 bg-orange-400/10 text-orange-400",
    developer: "border-violet-400/40 bg-violet-400/10 text-violet-400",
    client:    "border-cyan-primary/40 bg-cyan-primary/10 text-cyan-primary",
  };
  return (
    <span className={`font-mono text-[9px] border px-2 py-0.5 tracking-widest uppercase ${styles[role] ?? styles.client}`}>
      {role}
    </span>
  );
}

// ── main page ─────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const t = useT();
  const { user, signOut } = useAuth();
  const router = useRouter();

  const [profile,       setProfile]       = useState<Profile>(EMPTY);
  const [draft,         setDraft]         = useState<Profile>(EMPTY);
  const [loading,       setLoading]       = useState(true);
  const [editing,       setEditing]       = useState(false);
  const [saving,        setSaving]        = useState(false);
  const [saveError,     setSaveError]     = useState("");

  const [emailVerified,     setEmailVerified]     = useState(false);
  const [resendingEmail,    setResendingEmail]     = useState(false);
  const [emailResent,       setEmailResent]        = useState(false);

  const [deleteOpen,    setDeleteOpen]    = useState(false);
  const [deleteInput,   setDeleteInput]   = useState("");
  const [deleting,      setDeleting]      = useState(false);
  const [deleteError,   setDeleteError]   = useState("");

  // ── load ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) return;
    setEmailVerified(!!user.email_confirmed_at);

    apiFetch("/api/clients/me")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json() as Partial<Profile>;
        const p: Profile = {
          full_name:    data.full_name    ?? "",
          company_name: data.company_name ?? "",
          industry:     data.industry     ?? "",
          phone:        data.phone        ?? "",
          role:         data.role         ?? "client",
        };
        setProfile(p);
        setDraft(p);
      })
      .finally(() => setLoading(false));
  }, [user]);

  // ── save ──────────────────────────────────────────────────────────────────
  async function save() {
    setSaveError("");
    setSaving(true);
    try {
      const res = await apiFetch("/api/clients/me", {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      const d = await res.json() as { detail?: string };
      if (res.ok) {
        setProfile(draft);
        setEditing(false);
      } else {
        setSaveError(d.detail ?? t("dashboard.profile.saveFailed"));
      }
    } catch {
      setSaveError(t("dashboard.profile.networkError"));
    } finally {
      setSaving(false);
    }
  }

  function cancelEdit() {
    setDraft(profile);
    setSaveError("");
    setEditing(false);
  }

  // ── email verification ────────────────────────────────────────────────────
  async function resendVerification() {
    if (!user?.email) return;
    setResendingEmail(true);
    const supabase = getSupabase();
    await supabase.auth.resend({ type: "signup", email: user.email });
    setEmailResent(true);
    setResendingEmail(false);
    setTimeout(() => setEmailResent(false), 5000);
  }

  // ── delete account ────────────────────────────────────────────────────────
  async function deleteAccount() {
    if (deleteInput !== t("dashboard.profile.deleteModal.placeholder")) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await fetch("/api/clients/delete-account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      if (res.ok) {
        await signOut();
        router.push("/");
      } else {
        const d = await res.json() as { detail?: string };
        setDeleteError(d.detail ?? "Failed to delete account.");
      }
    } catch {
      setDeleteError("Network error.");
    } finally {
      setDeleting(false);
    }
  }

  const initials = profile.full_name
    ? profile.full_name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase()
    : (user?.email?.[0] ?? "?").toUpperCase();

  const editFields: { key: keyof Omit<Profile, "role">; label: string; placeholder: string }[] = [
    { key: "full_name",    label: t("dashboard.profile.fields.fullName"), placeholder: t("dashboard.profile.placeholders.fullName") },
    { key: "company_name", label: t("dashboard.profile.fields.company"),  placeholder: t("dashboard.profile.placeholders.company") },
    { key: "industry",     label: t("dashboard.profile.fields.industry"), placeholder: t("dashboard.profile.placeholders.industry") },
    { key: "phone",        label: t("dashboard.profile.fields.phone"),    placeholder: t("dashboard.profile.placeholders.phone") },
  ];

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <span className="font-mono text-xs text-text-muted animate-pulse tracking-widest">{t("dashboard.profile.loadingProfile")}</span>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-10 max-w-2xl mx-auto flex flex-col gap-8">

      {/* ── Avatar + name ── */}
      <div className="flex items-center gap-4 sm:gap-5">
        <div className="size-14 sm:size-16 rounded-full bg-cyan-primary/10 border-2 border-cyan-primary/30 flex items-center justify-center shrink-0">
          <span className="font-display text-xl font-black text-cyan-primary">{initials}</span>
        </div>
        <div className="flex flex-col gap-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display text-xl sm:text-2xl font-black text-text-primary tracking-tight break-words">
              {profile.full_name || t("dashboard.profile.yourName")}
            </h1>
            <Badge role={profile.role} />
          </div>
          <span className="font-mono text-xs text-text-muted break-all">{user?.email}</span>
        </div>
      </div>

      {/* ── Profile info card ── */}
      <div className="border border-bg-border bg-bg-surface">
        {/* Card header */}
        <div className="flex items-center justify-between px-4 md:px-5 py-3 border-b border-bg-border gap-3">
          <span className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("dashboard.profile.profileInfo")}</span>
          {!editing ? (
            <button
              onClick={() => setEditing(true)}
              className="flex items-center gap-1.5 font-mono text-[10px] text-cyan-primary hover:text-cyan-primary/80 transition-colors tracking-widest uppercase min-h-[36px] px-2"
            >
              <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M7.5 1.5l2 2L3 10H1V8L7.5 1.5z" strokeLinejoin="round" />
              </svg>
              {t("dashboard.profile.edit")}
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button onClick={cancelEdit} className="font-mono text-[10px] text-text-muted hover:text-text-primary transition-colors uppercase tracking-widest min-h-[36px] px-2">
                {t("dashboard.profile.cancel")}
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="font-mono text-[10px] bg-cyan-primary text-bg-base px-3 py-2 min-h-[36px] hover:bg-cyan-primary/90 transition-colors disabled:opacity-50 uppercase tracking-widest"
              >
                {saving ? t("dashboard.profile.saving") : t("dashboard.profile.save")}
              </button>
            </div>
          )}
        </div>

        {/* Card body */}
        <div className="px-4 md:px-5">
          {!editing ? (
            <>
              <InfoRow label="Full Name" value={profile.full_name} />
              <InfoRow label="Company"   value={profile.company_name} />
              <InfoRow label="Industry"  value={profile.industry} />
              <InfoRow label="Phone"     value={profile.phone} />
            </>
          ) : (
            <div className="flex flex-col gap-4 py-4">
              {editFields.map(({ key, label, placeholder }) => (
                <div key={key} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                  <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest sm:w-28 shrink-0">
                    {label}
                  </label>
                  <input
                    value={draft[key]}
                    onChange={(e) => setDraft(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={placeholder}
                    className="flex-1 bg-bg-card border border-bg-border focus:border-cyan-primary/60 outline-none px-3 py-2 min-h-[44px] font-body text-base text-text-primary placeholder:text-text-muted transition-colors"
                  />
                </div>
              ))}
              {saveError && (
                <p className="font-mono text-[10px] text-red-400">{saveError}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Verification card ── */}
      <div className="border border-bg-border bg-bg-surface">
        <div className="px-4 md:px-5 py-3.5 border-b border-bg-border">
          <span className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("dashboard.profile.verification")}</span>
        </div>
        <div className="px-4 md:px-5 divide-y divide-bg-border">
          {/* Email */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3.5">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("dashboard.profile.email")}</span>
              <span className="font-body text-sm text-text-primary break-all">{user?.email}</span>
            </div>
            {emailVerified ? (
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-green-400 shrink-0">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {t("dashboard.profile.verified")}
              </div>
            ) : (
              <div className="flex items-center gap-3 shrink-0 flex-wrap">
                <span className="font-mono text-[10px] text-yellow-400 flex items-center gap-1">
                  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <circle cx="5.5" cy="5.5" r="4.5" />
                    <path d="M5.5 3v3M5.5 7.5v.5" strokeLinecap="round" />
                  </svg>
                  {t("dashboard.profile.unverified")}
                </span>
                <button
                  onClick={resendVerification}
                  disabled={resendingEmail || emailResent}
                  className="font-mono text-[10px] border border-cyan-primary/30 text-cyan-primary px-3 py-2 min-h-[36px] hover:bg-cyan-primary/10 transition-colors disabled:opacity-50"
                >
                  {emailResent ? t("dashboard.profile.sent") : resendingEmail ? t("dashboard.profile.sending") : t("dashboard.profile.resendEmail")}
                </button>
              </div>
            )}
          </div>

          {/* Phone */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 py-3.5">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-mono text-[10px] text-text-muted uppercase tracking-widest">{t("dashboard.profile.phone")}</span>
              <span className={`font-body text-sm ${profile.phone ? "text-text-primary" : "text-text-muted italic"}`}>
                {profile.phone || t("dashboard.profile.notProvided")}
              </span>
            </div>
            {profile.phone ? (
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-text-muted shrink-0">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="5.5" cy="5.5" r="4.5" />
                  <path d="M5.5 3v3M5.5 7.5v.5" strokeLinecap="round" />
                </svg>
                {t("dashboard.profile.notVerified")}
              </div>
            ) : (
              <button
                onClick={() => setEditing(true)}
                className="font-mono text-[10px] text-text-muted hover:text-text-primary transition-colors uppercase tracking-widest min-h-[36px] px-2 self-start sm:self-auto"
              >
                {t("dashboard.profile.addPhone")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Danger zone ── */}
      <div className="border border-bg-border bg-bg-surface">
        <div className="px-4 md:px-5 py-3.5 border-b border-bg-border">
          <span className="font-mono text-[9px] text-text-muted uppercase tracking-widest">{t("dashboard.profile.accountActions")}</span>
        </div>
        <div className="px-4 md:px-5 py-4 flex items-center gap-3 flex-wrap">
          <button
            onClick={() => void signOut()}
            className="flex items-center gap-2 px-4 py-2.5 min-h-[44px] border border-bg-border text-text-secondary font-mono text-[10px] tracking-widest uppercase hover:text-text-primary hover:border-text-muted transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M8 2h2a1 1 0 011 1v6a1 1 0 01-1 1H8M5 9l3-3-3-3M8 6H1" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t("dashboard.profile.signOut")}
          </button>
          <button
            onClick={() => setDeleteOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 min-h-[44px] border border-red-500/30 text-red-400 font-mono text-[10px] tracking-widest uppercase hover:bg-red-500/10 transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M2 3h8M4 3V2h4v1M5 5.5v3M7 5.5v3M3 3l.5 7h5L9 3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {t("dashboard.profile.deleteAccount")}
          </button>
        </div>
      </div>

      {/* ── Delete confirmation modal ── */}
      {deleteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg-base/80 backdrop-blur-sm px-4">
          <div className="bg-bg-surface border border-red-500/30 w-full max-w-sm p-6 flex flex-col gap-5">
            <div>
              <h2 className="font-display text-lg font-black text-text-primary">{t("dashboard.profile.deleteModal.title")}</h2>
              <p className="font-body text-sm text-text-secondary mt-1 leading-relaxed">
                {t("dashboard.profile.deleteModal.desc1")} <span className="text-red-400 font-semibold">{t("dashboard.profile.deleteModal.desc2")}</span>.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-mono text-[10px] text-text-muted uppercase tracking-widest">
                {t("dashboard.profile.deleteModal.typeLabel")} <span className="text-red-400">{t("dashboard.profile.deleteModal.placeholder")}</span> {t("dashboard.profile.deleteModal.toConfirm")}
              </label>
              <input
                value={deleteInput}
                onChange={e => setDeleteInput(e.target.value)}
                placeholder={t("dashboard.profile.deleteModal.placeholder")}
                className="bg-bg-card border border-red-500/30 focus:border-red-500/60 outline-none px-3 py-2.5 min-h-[44px] font-mono text-base text-text-primary placeholder:text-text-muted transition-colors"
              />
            </div>

            {deleteError && (
              <p className="font-mono text-[10px] text-red-400">{deleteError}</p>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => { setDeleteOpen(false); setDeleteInput(""); setDeleteError(""); }}
                className="flex-1 px-4 py-2.5 min-h-[44px] border border-bg-border text-text-secondary font-mono text-[10px] tracking-widest uppercase hover:text-text-primary transition-colors"
              >
                {t("dashboard.profile.deleteModal.cancel")}
              </button>
              <button
                onClick={() => void deleteAccount()}
                disabled={deleteInput !== t("dashboard.profile.deleteModal.placeholder") || deleting}
                className="flex-1 px-4 py-2.5 min-h-[44px] bg-red-500 text-white font-mono text-[10px] tracking-widest uppercase hover:bg-red-600 transition-colors disabled:opacity-40"
              >
                {deleting ? t("dashboard.profile.deleteModal.deleting") : t("dashboard.profile.deleteModal.deleteForever")}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
