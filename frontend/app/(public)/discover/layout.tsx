import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Discover — Find Your AI Solution",
  description:
    "Answer 11 quick questions and get a personalised shortlist of AI solutions built for your business, industry, and goals.",
  openGraph: {
    title: "Discover Your AI Solution — InAi",
    description:
      "Answer 11 quick questions and get a personalised AI recommendation for your business.",
    url: "https://inai.am/discover",
  },
  twitter: {
    title: "Discover Your AI Solution — InAi",
    description:
      "Answer 11 quick questions and get a personalised AI recommendation for your business.",
  },
};

export default function DiscoverLayout({ children }: { children: ReactNode }) {
  return children;
}
