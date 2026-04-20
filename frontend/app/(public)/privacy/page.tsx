import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "InAi privacy policy — how we collect, use, and protect your data.",
};

export default function PrivacyPage() {
  return (
    <>
      <Navbar />
      <main className="pt-24 pb-32 min-h-screen">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 md:pt-16">
          <div className="flex flex-col gap-4 mb-12">
            <BracketLabel variant="default">Legal</BracketLabel>
            <h1 className="font-display text-3xl font-black tracking-tight text-text-primary">Privacy Policy</h1>
            <span className="font-mono text-[10px] text-text-muted tracking-widest">Last updated: March 2026</span>
          </div>

          <div className="flex flex-col gap-8 font-body text-sm text-text-secondary leading-relaxed">
            {[
              { title: "1. Data We Collect", body: "We collect information you provide directly: name, email, company name, phone number, and business details when you create an account or book a demo. We also collect usage data including pages visited, features used, and API consumption for billing purposes." },
              { title: "2. How We Use Your Data", body: "Your data is used to provide and improve our services, send transactional communications (project updates, invoices), and personalise your experience on the platform. We do not sell your personal data to third parties." },
              { title: "3. Data Storage", body: "Your data is stored securely on Supabase infrastructure (PostgreSQL) with row-level security policies. Data is hosted in the EU region. Backups are encrypted at rest." },
              { title: "4. Third-Party Services", body: "We use Anthropic (AI processing), Twilio (SMS), and Resend (email). Each service processes only the minimum data required for its function." },
              { title: "5. Your Rights", body: "Under applicable law, you have the right to access, correct, or delete your personal data. To exercise these rights, contact us at privacy@inai.am. We will respond within 30 days." },
              { title: "6. Cookies", body: "We use strictly necessary cookies for authentication sessions. No tracking or advertising cookies are used. You can clear cookies at any time through your browser settings." },
              { title: "7. Contact", body: "For privacy-related inquiries: privacy@inai.am | InAi LLC, Yerevan, Republic of Armenia." },
            ].map(({ title, body }) => (
              <section key={title}>
                <h2 className="font-display text-base font-semibold text-text-primary mb-2">{title}</h2>
                <p>{body}</p>
              </section>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
