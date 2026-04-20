export type Category = "crm" | "ai_agents" | "automations" | "computer_vision" | "erp" | "analytics";
export type PricingTier = "starter" | "growth" | "enterprise";
export type Complexity = 1 | 2 | 3 | 4 | 5;

export interface Solution {
  slug: string;
  category: Category;
  title: string;
  short_desc: string;
  long_desc: string;
  pain_points: string[];
  features: string[];
  industries: string[];
  complexity: Complexity;
  roi_estimate: string;
  pricing_tier: PricingTier;
  demo_type?: string;
  featured?: boolean;
}

export const SOLUTIONS: Solution[] = [
  // ── CRM ───────────────────────────────────────────────────────────────────
  {
    slug: "ai-sales-pipeline",
    category: "crm",
    title: "AI Sales Pipeline",
    short_desc: "Automated deal tracking with AI-powered stage progression and follow-up scheduling.",
    long_desc: "Transform your sales process with an AI-powered CRM that automatically tracks every deal, scores lead quality, schedules follow-ups at the optimal moment, and gives your team a real-time view of the entire pipeline. Never let a deal fall through the cracks again.",
    pain_points: ["Deals forgotten in spreadsheets", "No follow-up reminders", "No pipeline visibility", "Manual data entry wasting hours"],
    features: ["Kanban pipeline board", "AI deal scoring (1-10)", "Automated follow-up scheduling", "Revenue forecasting", "Email + SMS integration", "Mobile app access"],
    industries: ["B2B Services", "Real Estate", "Finance", "Technology"],
    complexity: 3,
    roi_estimate: "34% higher close rate, 2× faster sales cycle",
    pricing_tier: "growth",
    demo_type: "crm",
    featured: true,
  },

  // ── AI AGENTS ─────────────────────────────────────────────────────────────
  {
    slug: "voice-ai-receptionist",
    category: "ai_agents",
    title: "Voice AI Receptionist",
    short_desc: "24/7 phone receptionist that books appointments, answers questions, and qualifies callers.",
    long_desc: "Your business never misses a call again. Our voice AI handles incoming calls with natural conversation, books appointments directly into your calendar, answers FAQ questions, qualifies leads with targeted questions, and seamlessly transfers complex calls to your team.",
    pain_points: ["Missed calls = missed revenue", "Receptionist costs $25K+/year", "After-hours calls go to voicemail", "Inconsistent call handling"],
    features: ["Natural voice conversation", "Calendar booking integration", "Call recording + transcription", "Lead qualification questions", "Hot-transfer to humans", "Multi-language support"],
    industries: ["Healthcare", "Legal", "Real Estate", "Hospitality", "Retail"],
    complexity: 3,
    roi_estimate: "Handle 80% of calls without human, 24/7",
    pricing_tier: "growth",
    demo_type: "voice",
    featured: true,
  },

  // ── AUTOMATIONS ───────────────────────────────────────────────────────────
  {
    slug: "lead-to-crm-automation",
    category: "automations",
    title: "Lead-to-CRM Automation",
    short_desc: "New form submission → AI qualifies → CRM deal created → team alerted. Zero manual steps.",
    long_desc: "Every lead form submission triggers a fully automated pipeline: AI qualification questions via email/SMS, automatic CRM deal creation with full context, Slack/email alerts to the right rep, and follow-up sequence launch — all within 60 seconds of the lead coming in.",
    pain_points: ["Manual lead import wastes hours", "Leads sit uncontacted for hours", "Data entry errors in CRM", "No automatic follow-up after forms"],
    features: ["Multi-form integration", "AI qualification flow", "CRM auto-populate", "Rep assignment logic", "Instant Slack/email alert", "Follow-up sequence trigger"],
    industries: ["All Industries"],
    complexity: 2,
    roi_estimate: "Response time: 60 seconds vs 4.5 hours average",
    pricing_tier: "starter",
    demo_type: "automation",
    featured: true,
  },

  // ── COMPUTER VISION ───────────────────────────────────────────────────────
  {
    slug: "defect-detection-system",
    category: "computer_vision",
    title: "Defect Detection System",
    short_desc: "AI inspects every product at line speed — 99.7% defect detection accuracy.",
    long_desc: "Human inspectors miss defects, fatigue, and can't match production line speed. Our computer vision system installs cameras at inspection points, trains on your specific defect types, and flags every non-conforming item in real time — at 120+ items per minute without slowing the line.",
    pain_points: ["Human inspectors catch only ~80% of defects", "Quality control can't keep up with line speed", "Defects caught too late in process", "Inconsistent inspection standards"],
    features: ["99.7% detection accuracy", "120+ items/minute inspection", "Custom defect category training", "Real-time line-stop trigger", "Defect image logging", "Quality dashboard"],
    industries: ["Manufacturing", "Food & Beverage", "Pharmaceuticals", "Electronics"],
    complexity: 4,
    roi_estimate: "40% reduction in quality-related returns",
    pricing_tier: "enterprise",
    demo_type: "vision",
    featured: true,
  },

  // ── ERP & OPERATIONS ──────────────────────────────────────────────────────
  {
    slug: "inventory-management-system",
    category: "erp",
    title: "Smart Inventory System",
    short_desc: "Real-time stock tracking across all locations with AI-powered reorder management.",
    long_desc: "Gain complete visibility into your inventory across all warehouses, stores, and transit. Track every item movement, automate reorder workflows, manage suppliers, and get instant alerts on low stock, expiring products, or discrepancies. Integrates with your existing ERP.",
    pain_points: ["No real-time stock visibility", "Manual inventory counts are slow and error-prone", "Multi-location stock management chaos", "No expiry date tracking"],
    features: ["Real-time multi-location tracking", "Barcode/RFID integration", "Expiry date alerts", "Discrepancy detection", "Supplier management", "ERP integration"],
    industries: ["Retail", "Wholesale", "Healthcare", "Food & Beverage", "Manufacturing"],
    complexity: 3,
    roi_estimate: "99.9% inventory accuracy vs 92% manual",
    pricing_tier: "growth",
    demo_type: "erp",
    featured: true,
  },

  // ── DATA & ANALYTICS ──────────────────────────────────────────────────────
  {
    slug: "real-time-business-dashboard",
    category: "analytics",
    title: "Real-Time Business Dashboard",
    short_desc: "All your KPIs in one place, updating live — from every tool you use.",
    long_desc: "Stop waiting for reports. Our business dashboard pulls data from your CRM, POS, web analytics, advertising, and operations tools in real time. Every KPI you care about — revenue, pipeline, conversions, costs, and more — displayed on a single screen, always up to date.",
    pain_points: ["KPIs scattered across 8 different tools", "Reports always lag reality by days", "Executives making decisions on stale data", "No single source of truth"],
    features: ["50+ native integrations", "Real-time data refresh", "Custom KPI builder", "Mobile app + TV mode", "Threshold alerts", "Drill-down capability"],
    industries: ["All Industries"],
    complexity: 2,
    roi_estimate: "Decisions made 3× faster with real-time data",
    pricing_tier: "growth",
    demo_type: "analytics",
    featured: true,
  },
] as const;

// Lookup helpers
export function getSolution(slug: string): Solution | undefined {
  return SOLUTIONS.find((s) => s.slug === slug);
}

export function getSolutionsByCategory(category: Category): Solution[] {
  return SOLUTIONS.filter((s) => s.category === category);
}

export function getFeaturedSolutions(): Solution[] {
  return SOLUTIONS.filter((s) => s.featured);
}

export const CATEGORY_META: Record<Category, { label: string; accent: string; icon: string }> = {
  crm:              { label: "CRM Systems",       accent: "#00d4d0", icon: "◈" },
  ai_agents:        { label: "AI Agents",          accent: "#a855f7", icon: "◉" },
  automations:      { label: "Automations",        accent: "#34d399", icon: "◎" },
  computer_vision:  { label: "Computer Vision",   accent: "#60a5fa", icon: "◑" },
  erp:              { label: "ERP & Operations",   accent: "#fb923c", icon: "◐" },
  analytics:        { label: "Data & Analytics",   accent: "#f472b6", icon: "◌" },
};

export const PRICING_LABELS: Record<PricingTier, { label: string; price: string; color: string }> = {
  starter:    { label: "Starter",    price: "Custom", color: "#34d399" },
  growth:     { label: "Growth",     price: "Custom", color: "#00d4d0" },
  enterprise: { label: "Enterprise", price: "Custom", color: "#a855f7" },
};
