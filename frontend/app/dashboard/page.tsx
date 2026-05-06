"use client";

import { createClient } from "@/lib/supabase/client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/lib/hooks/useAuth";
import { useT } from "@/lib/i18n";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import type { SolutionAssignment, Invoice, Project, AssignmentStatus, InvoiceStatus } from "@/lib/types/entities";

/* ── Types ───────────────────────────────────────────────────── */
interface Profile {
  onboarding_complete: boolean;
  full_name: string;
  company_name: string | null;
}

interface Notification {
  id: string;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
}

/* ── Constants (non-translated) ───────────────────────────────── */
const STAGE_COLORS: Record<string, string> = {
  development:   "#60a5fa",
  testing:       "#facc15",
  client_review: "#fb923c",
  live:          "#00d4d0",
  maintenance:   "#a0a0a0",
};

const ASSIGNMENT_STATUS_STYLE: Record<AssignmentStatus, string> = {
  active:    "text-cyan-primary border-cyan-primary/30",
  paused:    "text-yellow-400   border-yellow-400/30",
  cancelled: "text-text-muted   border-bg-border",
};

const INVOICE_STATUS_COLOR: Record<InvoiceStatus, string> = {
  draft:          "text-text-muted",
  sent:           "text-yellow-400",
  pending_review: "text-orange-400",
  paid:           "text-cyan-primary",
  overdue:        "text-red-400",
  cancelled:      "text-text-muted line-through",
};

/* ── Helpers ─────────────────────────────────────────────────── */
function fmtAMD(n: number) { return `${n.toLocaleString()} AMD`; }
function fmtDate(s: string | null) {
  if (!s) return "—";
  return new Date(s).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
}
function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

type Tab = "projects" | "invoices" | "solutions";

/* ── Component ────────────────────────────────────────────────── */
export default function DashboardPage() {
  const { user } = useAuth();
  const t        = useT();

  const [profile,       setProfile]       = useState<Profile | null>(null);
  const [assignments,   setAssignments]   = useState<SolutionAssignment[]>([]);
  const [invoices,      setInvoices]      = useState<Invoice[]>([]);
  const [projects,      setProjects]      = useState<Project[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [loadError,     setLoadError]     = useState<string | null>(null);
  const [tab,           setTab]           = useState<Tab>("projects");

  const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
    draft:          t("dashboard.invoiceStatuses.draft"),
    sent:           t("dashboard.invoiceStatuses.sent"),
    pending_review: t("dashboard.invoiceStatuses.pending_review"),
    paid:           t("dashboard.invoiceStatuses.paid"),
    overdue:        t("dashboard.invoiceStatuses.overdue"),
    cancelled:      t("dashboard.invoiceStatuses.cancelled"),
  };

  const CYCLE_LABEL: Record<string, string> = {
    monthly:  t("dashboard.billingCycles.monthly"),
    annual:   t("dashboard.billingCycles.annual"),
    one_time: t("dashboard.billingCycles.one_time"),
  };

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid) { setLoading(false); return; }

      Promise.all([
        supabase
          .from("profiles")
          .select("onboarding_complete, full_name, company_name")
          .eq("id", uid)
          .single(),

        fetch("/api/client/overview").then(r =>
          r.ok
            ? (r.json() as Promise<{ projects: Project[]; assignments: SolutionAssignment[]; invoices: Invoice[] }>)
            : { projects: [] as Project[], assignments: [] as SolutionAssignment[], invoices: [] as Invoice[] }
        ),

        supabase
          .from("notifications")
          .select("id, title, body, is_read, created_at")
          .eq("client_id", uid)
          .eq("is_read", false)
          .limit(5),
      ]).then(([prof, overview, notif]) => {
        setProfile(prof.data ?? null);
        setAssignments(overview.assignments ?? []);
        setInvoices(overview.invoices ?? []);
        setProjects(overview.projects ?? []);
        setNotifications(notif.data ?? []);
        setLoading(false);
      }).catch((e: Error) => {
        setLoadError(e.message || "Failed to load dashboard");
        setLoading(false);
      });
    });
  }, []);

  const handleOnboardingComplete = () => {
    setProfile(p => p ? { ...p, onboarding_complete: true } : p);
  };

  if (!loading && profile && !profile.onboarding_complete) {
    return <OnboardingWizard userId={user?.id ?? ""} onComplete={handleOnboardingComplete} />;
  }

  /* ── Derived summary ─────────────────────────────────────── */
  const activeSolutions  = assignments.filter(a => a.status === "active").length;
  const unpaidInvoices   = invoices.filter(i => i.status === "sent" || i.status === "overdue");
  const totalUnpaid      = unpaidInvoices.reduce((s, i) => s + i.total_amd, 0);
  const activeProjects   = projects.filter(p => p.stage !== "live" && p.stage !== "maintenance");

  const nextBilling = assignments
    .filter(a => a.status === "active" && a.next_billing_date)
    .map(a => a.next_billing_date!)
    .sort()[0] ?? null;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-4 md:p-8 max-w-4xl mx-auto">

        {/* ── Header ─────────────────────────────────────────── */}
        <div className="pt-4 pb-8 flex flex-col gap-2">
          <BracketLabel variant="cyan">{t("dashboard.title")}</BracketLabel>
          <h1 className="font-display text-3xl font-black text-text-primary tracking-tight">
            {t("dashboard.welcomeBack")}{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}
          </h1>
          {profile?.company_name && (
            <p className="font-mono text-[10px] text-text-muted tracking-widest uppercase">
              {profile.company_name}
            </p>
          )}
        </div>

        {/* ── Notifications ──────────────────────────────────── */}
        {notifications.length > 0 && (
          <section className="mb-8">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                {t("dashboard.notifications")} ({notifications.length})
              </h2>
              <button
                onClick={async () => {
                  if (!user) return;
                  const supabase = createClient();
                  await supabase.rpc("mark_notifications_read", { p_client_id: user.id });
                  setNotifications([]);
                }}
                className="font-mono text-[9px] text-text-muted hover:text-cyan-primary transition-colors tracking-widest uppercase min-h-[36px] px-2"
              >
                {t("dashboard.markAllRead")}
              </button>
            </div>
            <div className="flex flex-col gap-2">
              {notifications.map(n => (
                <div key={n.id} className="flex items-start gap-3 p-3 bg-bg-card border border-cyan-primary/20">
                  <div className="size-1.5 rounded-full bg-cyan-primary mt-1.5 shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-body text-xs text-text-primary">{n.title}</span>
                    {n.body && <span className="font-body text-xs text-text-muted">{n.body}</span>}
                    <span className="font-mono text-[9px] text-text-muted">{timeAgo(n.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {loadError && !loading && (
          <div className="mb-6 px-4 py-3 border border-red-500/30 bg-red-500/5 font-mono text-xs text-red-400">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map(i => <div key={i} className="h-24 bg-bg-card border border-bg-border animate-pulse" />)}
          </div>
        ) : (
          <>
            {/* ── Summary cards ──────────────────────────────── */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
              <SummaryCard
                label={t("dashboard.activeSolutions")}
                value={String(activeSolutions)}
                accent={activeSolutions > 0}
              />
              <SummaryCard
                label={t("dashboard.outstanding")}
                value={totalUnpaid > 0 ? fmtAMD(totalUnpaid) : t("dashboard.none")}
                accent={totalUnpaid > 0}
                accentColor="yellow"
              />
              <SummaryCard
                label={t("dashboard.activeProjects")}
                value={String(activeProjects.length)}
                accent={activeProjects.length > 0}
              />
              <SummaryCard
                label={t("dashboard.nextBilling")}
                value={fmtDate(nextBilling)}
                accent={false}
              />
            </div>

            {/* ── Unpaid banner ───────────────────────────────── */}
            {unpaidInvoices.length > 0 && (
              <div className="mb-6 p-4 border border-yellow-500/30 bg-yellow-500/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <span className="font-mono text-[10px] text-yellow-400 tracking-widest uppercase block mb-1">
                    {t("dashboard.paymentDue")}
                  </span>
                  <span className="font-body text-sm text-text-primary">
                    {unpaidInvoices.length}{" "}
                    {INVOICE_STATUS_LABEL["sent"]}{" "}·{" "}
                    <strong className="text-yellow-400">{fmtAMD(totalUnpaid)}</strong>
                  </span>
                </div>
                <Link href={`/dashboard/billing/pay/${unpaidInvoices[0].id}`}>
                  <Button variant="filled" size="sm">{t("dashboard.payNow")}</Button>
                </Link>
              </div>
            )}

            {/* ── Tabs ─────────────────────────────────────────── */}
            <div className="flex gap-0 mb-6 border-b border-bg-border overflow-x-auto">
              {(["projects", "invoices", "solutions"] as Tab[]).map(tabKey => (
                <button
                  key={tabKey}
                  onClick={() => setTab(tabKey)}
                  className={`px-4 sm:px-5 py-3 min-h-[44px] whitespace-nowrap font-mono text-[10px] tracking-widest uppercase transition-colors border-b-2 -mb-px ${
                    tab === tabKey
                      ? "border-cyan-primary text-cyan-primary"
                      : "border-transparent text-text-muted hover:text-text-primary"
                  }`}
                >
                  {tabKey === "projects"  ? `${t("dashboard.tabs.projects")} (${activeProjects.length})`   : ""}
                  {tabKey === "invoices"  ? `${t("dashboard.tabs.invoices")} (${invoices.length})`          : ""}
                  {tabKey === "solutions" ? `${t("dashboard.tabs.solutions")} (${assignments.length})`      : ""}
                </button>
              ))}
            </div>

            {/* ── Tab: Projects ────────────────────────────────── */}
            {tab === "projects" && (
              <div className="flex flex-col gap-4">
                {projects.length === 0 ? (
                  <EmptyState
                    msg={t("dashboard.noProjects")}
                    hint={t("dashboard.noProjectsHint")}
                  />
                ) : (
                  projects.map(p => <ProjectCard key={p.id} project={p} />)
                )}
              </div>
            )}

            {/* ── Tab: Invoices ─────────────────────────────────── */}
            {tab === "invoices" && (
              <div className="flex flex-col gap-3">
                {invoices.length === 0 ? (
                  <EmptyState
                    msg={t("dashboard.noInvoices")}
                    hint={t("dashboard.noInvoicesHint")}
                  />
                ) : (
                  invoices.map(inv => (
                    <div key={inv.id} className="flex flex-col sm:flex-row sm:items-center gap-4 px-4 md:px-5 py-4 bg-bg-card border border-bg-border">
                      <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                        {inv.solution_name && (
                          <span className="font-body text-sm text-text-primary font-medium">
                            {inv.solution_name}
                          </span>
                        )}
                        <span className="font-mono text-xs text-text-muted">
                          {new Date(inv.period_start).toLocaleDateString("en", { month: "long", year: "numeric" })}
                          {" · "}{new Date(inv.period_start).toLocaleDateString()} – {new Date(inv.period_end).toLocaleDateString()}
                        </span>
                        {inv.due_date && (
                          <span className={`font-mono text-[10px] ${inv.status === "overdue" ? "text-red-400" : "text-text-muted"}`}>
                            {t("dashboard.due")} {fmtDate(inv.due_date)}
                          </span>
                        )}
                      </div>

                      <span className="font-mono text-base font-bold text-text-primary sm:w-36">
                        {fmtAMD(inv.total_amd)}
                      </span>

                      <span className={`font-mono text-[10px] tracking-widest uppercase sm:w-32 ${INVOICE_STATUS_COLOR[inv.status as InvoiceStatus] ?? "text-text-muted"}`}>
                        {INVOICE_STATUS_LABEL[inv.status as InvoiceStatus] ?? inv.status}
                      </span>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {inv.pdf_url && (
                          <a href={inv.pdf_url} target="_blank" rel="noopener noreferrer">
                            <Button variant="outlined" size="sm">PDF</Button>
                          </a>
                        )}
                        {(inv.status === "sent" || inv.status === "overdue") && (
                          <Link href={`/dashboard/billing/pay/${inv.id}`}>
                            <Button variant="filled" size="sm">{t("dashboard.payNow")}</Button>
                          </Link>
                        )}
                        {inv.status === "pending_review" && (
                          <Link href={`/dashboard/billing/pay/${inv.id}`}>
                            <Button variant="outlined" size="sm">{t("dashboard.updateProof")}</Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))
                )}
                <Link href="/dashboard/billing"
                  className="font-mono text-[10px] text-text-muted hover:text-cyan-primary tracking-widest uppercase transition-colors self-start mt-1">
                  {t("dashboard.viewAllInvoices")}
                </Link>
              </div>
            )}

            {/* ── Tab: Solutions ────────────────────────────────── */}
            {tab === "solutions" && (
              <div className="flex flex-col gap-3">
                {assignments.length === 0 ? (
                  <EmptyState
                    msg={t("dashboard.noSolutions")}
                    hint={t("dashboard.noSolutionsHint")}
                  />
                ) : (
                  assignments.map(a => {
                    const sol = a.solution as { title_en?: string; category?: string } | null;
                    return (
                      <div key={a.id} className="flex flex-col sm:flex-row sm:items-center gap-4 px-4 md:px-5 py-4 bg-bg-card border border-bg-border">
                        <div className="flex-1 flex flex-col gap-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-body text-sm text-text-primary font-medium">
                              {sol?.title_en ?? t("common.name")}
                            </span>
                            {sol?.category && (
                              <span className="font-mono text-[8px] text-text-muted border border-bg-border px-1.5 py-0.5 tracking-widest uppercase">
                                {sol.category}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-text-muted">
                            {t("dashboard.started")} {fmtDate(a.start_date)}
                            {a.next_billing_date && ` · ${t("dashboard.nextBillingLabel")} ${fmtDate(a.next_billing_date)}`}
                          </span>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-left sm:text-right">
                            <span className="font-mono text-sm font-bold text-text-primary block">
                              {fmtAMD(a.price_amd)}
                            </span>
                            <span className="font-mono text-[10px] text-text-muted">
                              {CYCLE_LABEL[a.billing_cycle] ?? a.billing_cycle}
                            </span>
                          </div>

                          <span className={`font-mono text-[9px] border px-2 py-1 tracking-widest uppercase ${ASSIGNMENT_STATUS_STYLE[a.status]}`}>
                            {a.status}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* ── Sub-components ────────────────────────────────────────────── */
function SummaryCard({
  label, value, accent, accentColor = "cyan",
}: {
  label: string; value: string; accent: boolean; accentColor?: "cyan" | "yellow";
}) {
  const accentCls = accent
    ? accentColor === "yellow"
      ? "border-yellow-500/30 bg-yellow-500/5"
      : "border-cyan-primary/20 bg-cyan-primary/5"
    : "border-bg-border bg-bg-card";

  const valueCls = accent
    ? accentColor === "yellow" ? "text-yellow-400" : "text-cyan-primary"
    : "text-text-primary";

  return (
    <div className={`p-4 border flex flex-col gap-1 ${accentCls}`}>
      <span className="font-mono text-[9px] tracking-widest text-text-muted uppercase">{label}</span>
      <span className={`font-mono text-base font-bold leading-tight ${valueCls}`}>{value}</span>
    </div>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const t          = useT();
  const stageColor = STAGE_COLORS[project.stage] ?? "#555";
  const stageKeys  = ["development", "testing", "client_review", "live", "maintenance"];
  const stageIdx   = stageKeys.indexOf(project.stage);
  const developer  = project.developer as { full_name?: string } | null;

  const stageLabel = t(`dashboard.projectStages.${project.stage as "development" | "testing" | "client_review" | "live" | "maintenance"}`);

  return (
    <div className="p-5 bg-bg-card border border-bg-border">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex flex-col gap-1 flex-1 min-w-0">
          <h3 className="font-display text-sm font-semibold text-text-primary truncate">
            {project.solution_name}
          </h3>
          {project.stage_description && (
            <p className="font-body text-xs text-text-secondary">{project.stage_description}</p>
          )}
          {developer?.full_name && (
            <div className="flex items-center gap-1.5">
              <span className="size-1 rounded-full bg-violet-400/60" />
              <span className="font-mono text-[9px] text-violet-400/80">{developer.full_name}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className="font-mono text-[9px] border px-1.5 py-0.5 tracking-widest uppercase"
            style={{ color: stageColor, borderColor: `${stageColor}40` }}>
            {stageLabel}
          </span>
          {project.deadline && (
            <span className="font-mono text-[9px] text-text-muted">
              {t("dashboard.due")} {new Date(project.deadline).toLocaleDateString("en", { month: "short", day: "numeric" })}
            </span>
          )}
        </div>
      </div>

      {/* Progress pipeline */}
      <div className="flex items-center gap-1">
        {stageKeys.map((key, i) => (
          <div key={key} className="flex items-center gap-1 flex-1">
            <div className="h-px flex-1 transition-all duration-500"
              style={{ background: i <= stageIdx ? stageColor : "#333" }} />
            <div className="size-2 rounded-full shrink-0 transition-all duration-500"
              style={{ background: i <= stageIdx ? stageColor : "#333" }} />
          </div>
        ))}
      </div>

      {project.stage === "client_review" && (
        <div className="mt-3">
          <Link href="/dashboard/projects">
            <Button variant="outlined" size="sm">{t("dashboard.reviewApprove")}</Button>
          </Link>
        </div>
      )}
    </div>
  );
}

function EmptyState({ msg, hint }: { msg: string; hint: string }) {
  return (
    <div className="py-14 text-center border border-dashed border-bg-border">
      <p className="font-body text-sm text-text-secondary">{msg}</p>
      <p className="font-mono text-[10px] text-text-muted mt-1 tracking-widest">{hint}</p>
    </div>
  );
}
