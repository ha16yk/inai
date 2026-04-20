import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Careers — InAi",
  description: "Join InAi — we're building the AI solutions platform for Armenian and international businesses.",
};

const ROLES = [
  {
    title: "Full-Stack AI Engineer",
    type: "Full-time",
    location: "Yerevan / Remote",
    tags: ["Next.js", "FastAPI", "Python", "LLMs"],
    desc: "Build and ship AI solutions end-to-end — from the React frontend to the LLM integration layer. You'll own full features and deploy real products to real clients.",
  },
  {
    title: "AI/ML Engineer",
    type: "Full-time",
    location: "Yerevan / Remote",
    tags: ["Python", "PyTorch", "LangChain", "Supabase"],
    desc: "Design and fine-tune the AI models powering our solutions. Work on production computer vision, NLP pipelines, and custom agent architectures.",
  },
  {
    title: "Product Designer",
    type: "Full-time",
    location: "Yerevan",
    tags: ["Figma", "Motion Design", "Design Systems"],
    desc: "Own the visual identity and UX of InAi's platform. Work closely with engineering to ship polished, high-end interfaces that clients love.",
  },
  {
    title: "Business Development",
    type: "Full-time",
    location: "Yerevan",
    tags: ["B2B Sales", "Armenian market", "CRM"],
    desc: "Build relationships with Armenian and regional businesses. Own the full sales cycle from outreach to close, with a strong pipeline of inbound leads.",
  },
];

const VALUES = [
  {
    icon: "◈",
    title: "Ship fast, own your work",
    desc: "We move at startup speed. Every engineer owns the full stack of their solutions and sees them go live within weeks.",
  },
  {
    icon: "◉",
    title: "AI-first everything",
    desc: "We don't bolt AI onto products — we build AI-native from the ground up. You'll work with the latest models and architectures.",
  },
  {
    icon: "◎",
    title: "Small team, big leverage",
    desc: "Under 15 people. No politics. Every person has direct impact on the product and the company's trajectory.",
  },
  {
    icon: "◐",
    title: "Built in Armenia",
    desc: "We're proud to be building world-class AI from Yerevan. We invest in the local tech ecosystem and hire local talent first.",
  },
];

export default function CareersPage() {
  return (
    <>
      <Navbar />
      <main className="pt-24 pb-32 min-h-screen">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          {/* Header */}
          <div className="pt-12 pb-16 flex flex-col gap-4 max-w-2xl">
            <BracketLabel variant="cyan">We&apos;re Hiring</BracketLabel>
            <h1 className="font-display text-[clamp(2rem,5vw,4rem)] font-black tracking-tight text-text-primary">
              Build AI That Runs<br />
              <span className="text-cyan-primary">Real Businesses</span>
            </h1>
            <p className="font-body text-sm text-text-secondary leading-relaxed">
              InAi is a small, fast-moving team building production AI solutions for
              Armenian and international businesses. If you want to ship real AI — not
              demos — and see your work in production fast, this is for you.
            </p>
          </div>

          {/* Values */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-bg-border mb-16">
            {VALUES.map(({ icon, title, desc }) => (
              <div key={title} className="bg-bg-base p-6 flex flex-col gap-3">
                <span className="text-2xl text-cyan-primary">{icon}</span>
                <h3 className="font-display text-sm font-semibold text-text-primary">{title}</h3>
                <p className="font-body text-xs text-text-secondary leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>

          {/* Open roles */}
          <div className="flex flex-col gap-4 mb-16">
            <div className="flex flex-col gap-1 mb-4">
              <BracketLabel variant="default">Open Positions</BracketLabel>
            </div>
            {ROLES.map((role) => (
              <div
                key={role.title}
                className="group border border-bg-border hover:border-cyan-primary/30 bg-bg-card p-6 flex flex-col gap-4 transition-colors duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-display text-base font-semibold text-text-primary group-hover:text-cyan-primary transition-colors">
                      {role.title}
                    </h3>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[10px] text-text-muted tracking-widest">{role.type}</span>
                      <span className="font-mono text-[10px] text-text-muted">·</span>
                      <span className="font-mono text-[10px] text-text-muted tracking-widest">{role.location}</span>
                    </div>
                  </div>
                  <Link href={`mailto:careers@inai.am?subject=Application: ${role.title}`}>
                    <Button variant="outlined" size="sm">Apply →</Button>
                  </Link>
                </div>
                <p className="font-body text-xs text-text-secondary leading-relaxed">{role.desc}</p>
                <div className="flex flex-wrap gap-2">
                  {role.tags.map((tag) => (
                    <span key={tag} className="font-mono text-[9px] px-2 py-0.5 border border-bg-border text-text-muted tracking-widest uppercase">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Spontaneous application */}
          <div className="border border-bg-border p-8 flex flex-col gap-4">
            <BracketLabel variant="default">Don&apos;t see your role?</BracketLabel>
            <h2 className="font-display text-xl font-black text-text-primary">Send an Open Application</h2>
            <p className="font-body text-sm text-text-secondary leading-relaxed max-w-lg">
              If you&apos;re exceptional at what you do and believe in what we&apos;re building,
              reach out anyway. We hire for talent, not just open headcount.
            </p>
            <Link href="mailto:careers@inai.am?subject=Open Application">
              <Button variant="filled" size="md">careers@inai.am →</Button>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
