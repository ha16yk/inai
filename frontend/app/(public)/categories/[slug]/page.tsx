"use client";

import { use } from "react";
import { notFound } from "next/navigation";
import { motion } from "framer-motion";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";
import { CRMDemo } from "@/components/demos/CRMDemo";
import { VoiceAgentDemo } from "@/components/demos/VoiceAgentDemo";
import { AutomationDemo } from "@/components/demos/AutomationDemo";
import { ObjectDetectionDemo } from "@/components/demos/ObjectDetectionDemo";
import { ERPDemo } from "@/components/demos/ERPDemo";
import { AnalyticsDemo } from "@/components/demos/AnalyticsDemo";

// ─── Category content registry ────────────────────────────────────────────────
const CATEGORIES = {
  crm: {
    label: "CRM Systems",
    accent: "#00d4d0",
    variant: "cyan" as const,
    icon: "◈",
    tagline: "Never Lose a Customer Again",
    intro:
      "Most businesses track customers in spreadsheets, sticky notes, and memory. Deals fall through the cracks. Follow-ups get forgotten. Revenue walks out the door. Our AI-powered CRM systems give every customer a complete history, automate follow-ups at the right moment, and tell you exactly which deals to focus on.",
    painPoints: [
      { title: "Deals Fall Through Cracks", desc: "Salespeople forget to follow up. No reminder system means lost revenue." },
      { title: "No Pipeline Visibility",    desc: "Management has no real-time view of where every deal stands." },
      { title: "Manual Data Entry",         desc: "Hours wasted typing contact info that could be auto-enriched." },
      { title: "No Churn Warning",          desc: "Customers leave quietly. You only find out when they're gone." },
    ],
    useCases: [
      { title: "Retail Chain",       desc: "Track every customer purchase, automate loyalty outreach, predict next purchase date." },
      { title: "Real Estate Agency", desc: "Manage buyer/seller relationships, auto-schedule viewings, score lead quality." },
      { title: "B2B Services",       desc: "Deal stage automation, proposal tracking, multi-stakeholder relationship mapping." },
      { title: "Financial Services", desc: "Client portfolio tracking, automated KYC reminders, meeting prep AI summaries." },
    ],
    solutions: [
      "AI Contact Enrichment",
      "Deal Stage Automation",
      "Smart Follow-up Agent",
      "Churn Prediction Model",
      "Meeting Scheduler AI",
      "Lead Scoring Engine",
      "Customer 360 View",
      "Pipeline Forecasting",
    ],
    industries: ["Retail", "Real Estate", "Finance", "B2B Services", "Healthcare", "Education"],
    roi: "Businesses using our CRM AI report 34% higher deal closure rates and 2.1× faster sales cycles.",
    DemoComponent: CRMDemo,
    demoTitle: "AI Sales Pipeline",
    demoDesc: "Click any deal card to advance it through the AI-scored pipeline. Watch how the system tracks deal value and stage automatically.",
  },

  ai_agents: {
    label: "AI Agents",
    accent: "#a855f7",
    variant: "violet" as const,
    icon: "◉",
    tagline: "Your Business Never Sleeps",
    intro:
      "Every missed call at midnight is a lost customer. Every support ticket that waits until Monday is a frustrated user. AI agents work 24/7, handle hundreds of conversations simultaneously, qualify leads before your team even wakes up, and escalate only when a human is truly needed.",
    painPoints: [
      { title: "After-Hours Inquiries Lost",  desc: "60% of leads contact you outside business hours. Without AI, they go to your competitor." },
      { title: "Support Team Overwhelmed",    desc: "80% of support questions are the same 20 questions. AI handles all of them instantly." },
      { title: "Slow Lead Qualification",     desc: "Sales reps spend hours on leads that never convert. AI qualifies in 2 minutes." },
      { title: "Inconsistent Responses",      desc: "Every agent answers differently. AI gives perfect, on-brand answers every time." },
    ],
    useCases: [
      { title: "Medical Clinic",         desc: "AI receptionist books appointments, answers FAQs, sends reminders — 24/7." },
      { title: "E-commerce Store",       desc: "Order tracking, return processing, product recommendations via chat." },
      { title: "Real Estate",            desc: "Qualify buyers, schedule viewings, answer property questions automatically." },
      { title: "HR Department",          desc: "Screen CVs, answer candidate questions, schedule interviews autonomously." },
    ],
    solutions: [
      "Voice AI Receptionist",
      "24/7 Support Agent",
      "Lead Qualification Bot",
      "AI Sales Development Rep",
      "Appointment Scheduling Agent",
      "CV Screening Agent",
      "FAQ Knowledge Bot",
      "Escalation Manager",
    ],
    industries: ["Healthcare", "E-commerce", "Real Estate", "Hospitality", "Legal", "Education"],
    roi: "Our AI agents handle 73% of customer inquiries without human involvement, reducing support costs by 60%.",
    DemoComponent: VoiceAgentDemo,
    demoTitle: "AI Voice Receptionist",
    demoDesc: "Press 'Start Call' to watch a live AI receptionist handle a booking request from start to finish — no human needed.",
  },

  automations: {
    label: "Automations",
    accent: "#34d399",
    variant: "default" as const,
    icon: "◎",
    tagline: "Work That Does Itself",
    intro:
      "Your team's time is too valuable to spend copying data between systems, manually sending follow-up emails, or building weekly reports by hand. We automate the workflows that steal your team's focus — connecting every tool you use and triggering the right action at the right time.",
    painPoints: [
      { title: "Copy-Paste Between Apps",   desc: "Data lives in silos. Moving it manually is error-prone and wastes hours daily." },
      { title: "Missed Follow-Up Sequences", desc: "Manual outreach is inconsistent. Some leads get 5 touches, others get none." },
      { title: "Delayed Reporting",         desc: "Weekly reports that take 4 hours to compile could run automatically every morning." },
      { title: "Approval Bottlenecks",      desc: "Invoices and requests sit waiting for someone to forward an email." },
    ],
    useCases: [
      { title: "Lead Nurturing",     desc: "New lead → AI qualifies → CRM deal created → email sequence starts → Slack alert to sales." },
      { title: "Invoice Processing", desc: "PDF arrives → AI extracts data → accounting system updated → approval request sent." },
      { title: "HR Onboarding",      desc: "New hire confirmed → accounts created → equipment ordered → buddy assigned automatically." },
      { title: "Inventory Reorder",  desc: "Stock drops below threshold → supplier contacted → PO created → finance notified." },
    ],
    solutions: [
      "Lead-to-CRM Automation",
      "Invoice Processing Flow",
      "HR Onboarding Pipeline",
      "Inventory Reorder Trigger",
      "Report Generation Bot",
      "Approval Routing System",
      "Email Sequence Engine",
      "Cross-App Data Sync",
    ],
    industries: ["All Industries", "Finance", "HR & Recruitment", "Operations", "Marketing", "Logistics"],
    roi: "Teams using our automation solutions reclaim an average of 14 hours per employee per week.",
    DemoComponent: AutomationDemo,
    demoTitle: "Workflow Automation",
    demoDesc: "Hit 'Run Flow' to watch a lead form submission automatically trigger qualification, CRM entry, and team notification — all in seconds.",
  },

  computer_vision: {
    label: "Computer Vision",
    accent: "#60a5fa",
    variant: "default" as const,
    icon: "◑",
    tagline: "Eyes on Every Corner of Your Business",
    intro:
      "You cannot manually inspect every product on a production line, watch every security camera, or count every customer entering your store. Computer vision gives your business an AI that sees everything, 24/7, at superhuman speed and accuracy — finding defects, counting people, verifying identities, and flagging anomalies before they become problems.",
    painPoints: [
      { title: "Quality Control Misses",    desc: "Human inspectors catch ~80% of defects. AI catches 99.7% without fatigue." },
      { title: "Security Blind Spots",      desc: "Hours of footage go unwatched. AI flags every incident in real time." },
      { title: "No Customer Footfall Data", desc: "You don't know peak hours, conversion rates, or zone heatmaps." },
      { title: "Manual Identity Checks",    desc: "Age verification and access control slow down operations and introduce errors." },
    ],
    useCases: [
      { title: "Manufacturing Plant",   desc: "Real-time defect detection on production line — 99.7% accuracy at 120 items/min." },
      { title: "Retail Store",          desc: "Customer counting, zone heatmaps, queue detection, self-checkout fraud prevention." },
      { title: "Warehouse / Logistics", desc: "Barcode scanning, damage detection, packing verification, forklift safety zones." },
      { title: "Office / Access Control", desc: "Authorized personnel recognition, visitor logging, after-hours intrusion alerts." },
    ],
    solutions: [
      "Defect Detection System",
      "People Counter & Heatmap",
      "License Plate Recognition",
      "Face Access Control",
      "Queue Length Monitor",
      "PPE Compliance Check",
      "Package Damage Detector",
      "Age Verification AI",
    ],
    industries: ["Manufacturing", "Retail", "Logistics", "Security", "Healthcare", "Hospitality"],
    roi: "Our computer vision clients report 40% reduction in quality-related returns and 3× faster security incident response.",
    DemoComponent: ObjectDetectionDemo,
    demoTitle: "Live Object Detection",
    demoDesc: "Switch between People Counter, Quality Control, and Security Monitor modes to see AI detection in real time.",
  },

  erp: {
    label: "ERP & Operations",
    accent: "#fb923c",
    variant: "default" as const,
    icon: "◐",
    tagline: "Run Your Business Like a Machine",
    intro:
      "Reactive operations kill businesses. You're placing emergency orders because no one noticed stock was low. Procurement is negotiating blind because no one scored your suppliers. Finance is chasing invoices manually. Our AI-powered ERP solutions make your operations predictive, not reactive — knowing what you need before you need it.",
    painPoints: [
      { title: "Stock-Outs & Over-Ordering",  desc: "Without AI forecasting, you either run out or tie up capital in excess inventory." },
      { title: "Reactive Procurement",        desc: "Orders placed in crisis mode cost 23% more than planned procurement." },
      { title: "Manual Inventory Counts",     desc: "Physical counts happen monthly. AI tracks in real-time with 99.9% accuracy." },
      { title: "Siloed Operations Data",      desc: "Finance, warehouse, and ops work from different spreadsheets. Decisions suffer." },
    ],
    useCases: [
      { title: "Retail Chain",       desc: "AI predicts demand per store, auto-generates reorder POs, alerts on expiring stock." },
      { title: "Manufacturer",       desc: "Production planning, raw material forecasting, supplier lead time optimization." },
      { title: "Restaurant Group",   desc: "Daily ingredient forecasting based on reservations, waste reduction, supplier scoring." },
      { title: "Distribution Centre", desc: "Real-time stock levels, pick-path optimization, inbound shipment tracking." },
    ],
    solutions: [
      "AI Demand Forecasting",
      "Inventory Management System",
      "Supplier Scoring Engine",
      "Procurement Automation",
      "Asset Tracking & Maintenance",
      "Production Planning AI",
      "Waste Reduction Module",
      "Multi-Location Stock Sync",
    ],
    industries: ["Retail", "Manufacturing", "Food & Beverage", "Logistics", "Healthcare", "Construction"],
    roi: "Clients reduce inventory carrying costs by 28% and stockout incidents by 91% within 3 months.",
    DemoComponent: ERPDemo,
    demoTitle: "Inventory Management",
    demoDesc: "Process orders, watch stock levels update in real time, and see AI low-stock alerts fire automatically.",
  },

  analytics: {
    label: "Data & Analytics",
    accent: "#f472b6",
    variant: "default" as const,
    icon: "◌",
    tagline: "Data You Can Actually Act On",
    intro:
      "Most businesses drown in data but starve for insight. Reports arrive days after decisions were needed. Anomalies go unnoticed until they become crises. The businesses that win are the ones that know what's happening in their business — in real time — and can predict what happens next.",
    painPoints: [
      { title: "Reports Always Late",       desc: "By the time the weekly report is ready, the opportunity has passed." },
      { title: "No Anomaly Detection",      desc: "A fraud pattern or churn spike goes unnoticed until significant damage is done." },
      { title: "Gut-Based Decisions",       desc: "Managers decide based on experience, not data — because the data isn't accessible." },
      { title: "Disconnected Data Sources", desc: "Your CRM, POS, web analytics, and ERP don't talk to each other." },
    ],
    useCases: [
      { title: "E-commerce",         desc: "Real-time revenue dashboard, customer LTV prediction, cart abandonment funnel analysis." },
      { title: "Finance & Banking",  desc: "Fraud detection, transaction anomaly alerts, portfolio performance attribution." },
      { title: "Marketing Agency",   desc: "Cross-channel attribution, campaign ROI, audience segmentation and lookalike modeling." },
      { title: "SaaS Product",       desc: "Churn prediction, feature usage analysis, NPS correlation, cohort retention curves." },
    ],
    solutions: [
      "Real-Time Business Dashboard",
      "Predictive Sales Forecasting",
      "Customer Churn Predictor",
      "Anomaly Detection Engine",
      "Customer Segmentation AI",
      "Attribution Modeling",
      "Cohort Analysis Tool",
      "Data Pipeline Builder",
    ],
    industries: ["E-commerce", "Finance", "SaaS", "Marketing", "Healthcare", "Hospitality"],
    roi: "Companies acting on real-time analytics outperform competitors by 26% on profitability within 12 months.",
    DemoComponent: AnalyticsDemo,
    demoTitle: "Business Analytics Dashboard",
    demoDesc: "Toggle between revenue, orders, traffic, and conversion metrics. Switch time ranges to see how the AI surfaces trends.",
  },
} as const;

type Slug = keyof typeof CATEGORIES;

const stagger = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden:  { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

export default function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug: slugParam } = use(params);
  const slug = slugParam as Slug;
  const cat  = CATEGORIES[slug];
  if (!cat) notFound();

  const { DemoComponent } = cat;

  return (
    <>
      <Navbar />
      <main className="pt-24 pb-0 min-h-screen">

        {/* ── Hero ──────────────────────────────────────────────────────── */}
        <section
          className="relative py-14 md:py-24 px-4 sm:px-6 overflow-hidden"
          style={{
            background: `radial-gradient(ellipse 70% 60% at 60% 50%, ${cat.accent}12, transparent 70%)`,
          }}
        >
          {/* Grid texture */}
          <div
            className="absolute inset-0 pointer-events-none opacity-[0.03]"
            style={{
              backgroundImage: `linear-gradient(${cat.accent} 1px, transparent 1px), linear-gradient(90deg, ${cat.accent} 1px, transparent 1px)`,
              backgroundSize: "40px 40px",
            }}
          />

          <div className="max-w-7xl mx-auto relative z-10">
            <div className="grid lg:grid-cols-2 gap-16 items-center">
              {/* Left — text */}
              <div className="flex flex-col gap-6">
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
                  <BracketLabel variant={cat.variant}>{cat.label}</BracketLabel>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                  className="font-display text-[clamp(2rem,4vw,3.8rem)] font-black tracking-tight text-text-primary leading-[1.05]"
                >
                  {cat.tagline}
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.2 }}
                  className="font-body text-sm text-text-secondary leading-relaxed max-w-lg"
                >
                  {cat.intro}
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.35 }}
                  className="flex flex-wrap gap-3"
                >
                  <Link href="/book-demo">
                    <Button variant="filled" size="md">Get a Free Demo →</Button>
                  </Link>
                  <Link href={`/solutions?category=${slug}`}>
                    <Button variant="outlined" size="md">Browse Solutions</Button>
                  </Link>
                </motion.div>

                {/* ROI callout */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.5, duration: 0.5 }}
                  className="flex items-start gap-3 p-4 border-l-2"
                  style={{ borderColor: cat.accent }}
                >
                  <p className="font-body text-xs text-text-secondary leading-relaxed italic">
                    {cat.roi}
                  </p>
                </motion.div>
              </div>

              {/* Right — demo */}
              <motion.div
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                    {cat.demoTitle}
                  </span>
                  <span
                    className="font-mono text-[9px] px-2 py-0.5 border tracking-widest"
                    style={{ color: cat.accent, borderColor: `${cat.accent}40` }}
                  >
                    LIVE DEMO
                  </span>
                </div>
                <DemoComponent />
                <p className="font-mono text-[9px] text-text-muted tracking-wide leading-relaxed">
                  {cat.demoDesc}
                </p>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ── Pain Points ───────────────────────────────────────────────── */}
        <section className="py-12 md:py-20 px-4 sm:px-6 bg-bg-surface">
          <div className="max-w-7xl mx-auto flex flex-col gap-12">
            <div className="flex flex-col items-center gap-3 text-center">
              <BracketLabel variant={cat.variant}>Problems We Solve</BracketLabel>
              <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
                Sound Familiar?
              </h2>
            </div>

            <motion.div
              variants={stagger}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-60px" }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-0 border border-bg-border"
            >
              {cat.painPoints.map(({ title, desc }, i) => (
                <motion.div
                  key={i}
                  variants={item}
                  className="flex flex-col gap-4 p-6 lg:p-8 border-b border-bg-border sm:border-b-0 sm:border-r last:border-b-0 sm:last:border-r-0 sm:[&:nth-child(even)]:border-r-0 lg:[&:nth-child(even)]:border-r group relative overflow-hidden"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-px"
                    style={{ background: `linear-gradient(90deg, ${cat.accent}60, transparent)` }}
                  />
                  <span
                    className="font-mono text-2xl font-black opacity-20 select-none"
                    style={{ color: cat.accent }}
                  >
                    0{i + 1}
                  </span>
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-sm font-semibold text-text-primary">{title}</h3>
                    <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ── Use Cases ─────────────────────────────────────────────────── */}
        <section className="py-12 md:py-20 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col gap-12">
            <div className="flex flex-col items-center gap-3 text-center">
              <BracketLabel variant={cat.variant}>Real Applications</BracketLabel>
              <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
                Who Uses This & How
              </h2>
            </div>

            <motion.div
              variants={stagger}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-60px" }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-6"
            >
              {cat.useCases.map(({ title, desc }, i) => (
                <motion.div
                  key={i}
                  variants={item}
                  className="flex gap-5 p-6 border border-bg-border bg-bg-card group hover:border-opacity-60 transition-colors duration-300"
                  style={{ ["--hover-color" as string]: cat.accent }}
                >
                  <span
                    className="font-display text-2xl shrink-0 mt-0.5"
                    style={{ color: cat.accent }}
                  >
                    {cat.icon}
                  </span>
                  <div className="flex flex-col gap-2">
                    <h3 className="font-display text-sm font-semibold text-text-primary">{title}</h3>
                    <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ── Solutions List ────────────────────────────────────────────── */}
        <section className="py-12 md:py-20 px-4 sm:px-6 bg-bg-surface">
          <div className="max-w-7xl mx-auto flex flex-col gap-12">
            <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-6">
              <div className="flex flex-col gap-3">
                <BracketLabel variant={cat.variant}>Solutions in this Category</BracketLabel>
                <h2 className="font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black tracking-tight text-text-primary">
                  {cat.solutions.length} Ready-to-Deploy Systems
                </h2>
              </div>
              <Link href={`/solutions?category=${slug}`}>
                <Button variant="outlined" size="sm">See All Solutions →</Button>
              </Link>
            </div>

            <motion.div
              variants={stagger}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, margin: "-60px" }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              {cat.solutions.map((sol, i) => (
                <motion.div
                  key={i}
                  variants={item}
                  className="flex items-center gap-3 p-4 border border-bg-border bg-bg-card hover:border-opacity-60 transition-colors duration-200 group cursor-default"
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: cat.accent }} />
                  <span className="font-body text-xs text-text-secondary leading-snug group-hover:text-text-primary transition-colors">
                    {sol}
                  </span>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ── Industries ────────────────────────────────────────────────── */}
        <section className="py-12 md:py-16 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto flex flex-col gap-8">
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="font-mono text-[10px] tracking-widest text-text-muted uppercase">
                Industries We Serve
              </span>
              <div className="flex flex-wrap gap-3 justify-center">
                {cat.industries.map((ind) => (
                  <span
                    key={ind}
                    className="font-mono text-xs px-4 py-2 border tracking-wide"
                    style={{ borderColor: `${cat.accent}30`, color: cat.accent }}
                  >
                    {ind}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── CTA ───────────────────────────────────────────────────────── */}
        <section
          className="py-14 md:py-24 px-4 sm:px-6 relative overflow-hidden"
          style={{
            background: `linear-gradient(135deg, ${cat.accent}0a 0%, transparent 60%)`,
          }}
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(ellipse 50% 80% at 100% 50%, ${cat.accent}08, transparent)`,
            }}
          />
          <div className="max-w-3xl mx-auto relative z-10 flex flex-col items-center gap-8 text-center">
            <BracketLabel variant={cat.variant}>{cat.label}</BracketLabel>
            <h2 className="font-display text-[clamp(1.8rem,4vw,3rem)] font-black tracking-tight text-text-primary">
              Ready to Deploy {cat.label} for Your Business?
            </h2>
            <p className="font-body text-sm text-text-secondary leading-relaxed max-w-lg">
              Book a 30-minute discovery call. We&apos;ll map your exact use case, scope the build,
              and give you a fixed quote — no surprises.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <Link href="/book-demo">
                <Button variant="filled" size="lg">Book Free Discovery Call →</Button>
              </Link>
              <Link href="/solutions">
                <Button variant="outlined" size="lg">Browse All 73 Solutions</Button>
              </Link>
            </div>

            {/* Back to categories */}
            <div className="flex items-center gap-6 flex-wrap justify-center">
              {(["crm", "ai_agents", "automations", "computer_vision", "erp", "analytics"] as Slug[])
                .filter((s) => s !== slug)
                .map((s) => (
                  <Link
                    key={s}
                    href={`/categories/${s}`}
                    className="font-mono text-[10px] tracking-widest text-text-muted hover:text-text-primary transition-colors uppercase"
                  >
                    {CATEGORIES[s].icon} {CATEGORIES[s].label}
                  </Link>
                ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
