import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "AI Solutions",
  description:
    "Browse 79 production-ready AI solutions across CRM, AI Agents, Automations, Computer Vision, ERP, and Analytics. Deploy in 2–8 weeks.",
  openGraph: {
    title: "AI Solutions — InAi",
    description:
      "79 production-ready AI solutions for your business. Deploy in 2–8 weeks.",
    url: "https://inai.am/solutions",
  },
  twitter: {
    title: "AI Solutions — InAi",
    description:
      "79 production-ready AI solutions for your business. Deploy in 2–8 weeks.",
  },
};

export default function SolutionsLayout({ children }: { children: ReactNode }) {
  return children;
}
