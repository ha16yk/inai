import type { Metadata } from "next";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { BracketLabel } from "@/components/ui/BracketLabel";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "InAi terms of service — the rules governing your use of our platform.",
};

export default function TermsPage() {
  return (
    <>
      <Navbar />
      <main className="pt-24 pb-32 min-h-screen">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 md:pt-16">
          <div className="flex flex-col gap-4 mb-12">
            <BracketLabel variant="default">Legal</BracketLabel>
            <h1 className="font-display text-3xl font-black tracking-tight text-text-primary">Terms of Service</h1>
            <span className="font-mono text-[10px] text-text-muted tracking-widest">Last updated: March 2026</span>
          </div>

          <div className="flex flex-col gap-8 font-body text-sm text-text-secondary leading-relaxed">
            {[
              { title: "1. Acceptance", body: "By accessing or using InAi's platform, you agree to be bound by these Terms. If you do not agree, do not use the platform." },
              { title: "2. Services", body: "InAi provides AI solution development, deployment, and maintenance services. The specific scope, timeline, and pricing for each project are defined in your individual service agreement." },
              { title: "3. Client Responsibilities", body: "Clients are responsible for providing accurate information, timely feedback during the Client Review stage, and payment of invoices within 14 days of issuance." },
              { title: "4. Intellectual Property", body: "Upon full payment, clients receive full ownership of custom-developed solutions. InAi retains the right to use anonymised project details as portfolio references." },
              { title: "5. Payments", body: "Invoices are issued monthly. Late payments accrue 1.5% monthly interest. InAi reserves the right to suspend services for accounts overdue by more than 30 days." },
              { title: "6. Limitation of Liability", body: "InAi's total liability shall not exceed the total fees paid in the 3 months prior to the claim. We are not liable for indirect, incidental, or consequential damages." },
              { title: "7. Governing Law", body: "These Terms are governed by the laws of the Republic of Armenia. Disputes shall be resolved in the courts of Yerevan." },
              { title: "8. Contact", body: "Legal inquiries: legal@inai.am | InAi LLC, Yerevan, Republic of Armenia." },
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
