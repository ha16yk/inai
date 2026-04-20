"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { TextReveal } from "@/components/animations/TextReveal";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

const STEPS = [
  {
    number: "01",
    title: "Describe Your Problem",
    desc: "Use our AI matcher or browse by category. Tell us what you need in plain language — our AI will find the right solution.",
    accent: "#00d4d0",
  },
  {
    number: "02",
    title: "Get Matched & Quoted",
    desc: "Our qualification agent asks 6 targeted questions to scope your project precisely. You receive a proposal within 24 hours.",
    accent: "#a855f7",
  },
  {
    number: "03",
    title: "We Build It",
    desc: "Your dedicated team builds, tests, and deploys your AI solution. Track progress in real-time through your client portal.",
    accent: "#34d399",
  },
  {
    number: "04",
    title: "Go Live & Scale",
    desc: "Launch with full support. Monitor usage, manage billing, and add more solutions as your business grows.",
    accent: "#00d4d0",
  },
];

/**
 * 4-step horizontal scroll reveal — each step fades up with GSAP ScrollTrigger stagger.
 * Applies: scroll-experience (scroll as narrative), antigravity-design-expert (staggered entrance)
 */
export function HowItWorksSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const steps = stepsRef.current;
    if (!section || !steps) return;

    const cards = steps.querySelectorAll<HTMLDivElement>(".step-card");
    gsap.set(cards, { opacity: 0, y: 50 });

    const st = ScrollTrigger.create({
      trigger: section,
      start: "top 70%",
      once: true,
      onEnter: () => {
        gsap.to(cards, {
          opacity: 1,
          y: 0,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.18,
        });
      },
    });

    return () => st.kill();
  }, []);

  return (
    <section ref={sectionRef} className="py-16 md:py-24 lg:py-32 px-4 sm:px-6 bg-bg-surface">
      <div className="max-w-7xl mx-auto flex flex-col gap-10 md:gap-16">
        {/* Header */}
        <div className="flex flex-col items-center gap-4 text-center">
          <BracketLabel variant="violet">Process</BracketLabel>
          <TextReveal
            text="From Idea to Live in Weeks"
            as="h2"
            trigger="scroll"
            className="font-display text-[clamp(1.8rem,4vw,3.5rem)] font-black tracking-tight text-text-primary"
          />
          <p className="font-body text-sm text-text-secondary max-w-md">
            A battle-tested delivery process built for speed without sacrificing quality.
          </p>
        </div>

        {/* Steps */}
        <div
          ref={stepsRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-0 border border-bg-border"
        >
          {STEPS.map(({ number, title, desc, accent }, i) => (
            <div
              key={number}
              className="step-card relative flex flex-col gap-6 p-6 lg:p-8 border-b sm:border-b sm:border-r border-bg-border last:border-b-0 sm:[&:nth-child(even)]:border-r-0 lg:[&:nth-child(even)]:border-r lg:border-b-0 lg:last:border-r-0"
            >
              {/* Connector line */}
              {i < STEPS.length - 1 && (
                <div className="hidden lg:block absolute top-[3.5rem] right-0 w-px h-6 bg-bg-border" />
              )}

              {/* Number */}
              <div
                className="font-mono text-[4rem] font-black leading-none tabular-nums select-none"
                style={{ color: `${accent}20` }}
              >
                {number}
              </div>

              {/* Content */}
              <div className="flex flex-col gap-3">
                <h3 className="font-display text-base font-semibold text-text-primary tracking-tight">
                  {title}
                </h3>
                <p className="font-body text-xs text-text-secondary leading-relaxed">
                  {desc}
                </p>
              </div>

              {/* Bottom accent line */}
              <div
                className="absolute inset-x-0 bottom-0 h-px"
                style={{ background: `linear-gradient(90deg, ${accent}40, transparent)` }}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
