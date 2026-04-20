"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

interface TextRevealProps {
  /** The text to animate — split word-by-word */
  text: string;
  /** HTML tag to render */
  as?: "h1" | "h2" | "h3" | "p" | "span";
  className?: string;
  /** Stagger delay between words in seconds (default 0.08) */
  stagger?: number;
  /** Trigger on scroll (default) or immediately on mount */
  trigger?: "scroll" | "mount";
  /** Delay before animation starts (seconds) */
  delay?: number;
}

/**
 * GSAP word-by-word reveal.
 * Each word wraps in overflow:hidden clip so they slide up from below.
 *
 * Applies: antigravity-design-expert (staggered entrances, never all at once),
 *          scroll-experience (scroll-triggered reveals)
 */
export function TextReveal({
  text,
  as: Tag = "h1",
  className = "",
  stagger = 0.08,
  trigger = "scroll",
  delay = 0,
}: TextRevealProps) {
  const containerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Split into word spans — built via DOM API to prevent XSS
    const words = text.split(" ");
    el.textContent = "";
    const frag = document.createDocumentFragment();
    words.forEach((word) => {
      const outer = document.createElement("span");
      outer.className = "inline-block overflow-hidden leading-none";
      outer.style.verticalAlign = "bottom";
      const inner = document.createElement("span");
      inner.className = "inline-block will-change-transform word-inner";
      inner.textContent = word;
      outer.appendChild(inner);
      frag.appendChild(outer);
      frag.appendChild(document.createTextNode("\u00A0"));
    });
    el.appendChild(frag);

    const inners = el.querySelectorAll<HTMLSpanElement>(".word-inner");

    // Start hidden
    gsap.set(inners, { yPercent: 110, opacity: 0 });

    const anim = gsap.to(inners, {
      yPercent: 0,
      opacity: 1,
      duration: 0.9,
      ease: "power3.out",
      stagger,
      delay,
      paused: trigger === "scroll",
    });

    let st: ScrollTrigger | undefined;

    if (trigger === "scroll") {
      st = ScrollTrigger.create({
        trigger: el,
        start: "top 85%",
        once: true,
        onEnter: () => anim.play(),
      });
    } else {
      anim.play();
    }

    return () => {
      anim.kill();
      st?.kill();
    };
  }, [text, stagger, trigger, delay]);

  return (
    // @ts-expect-error — dynamic tag
    <Tag ref={containerRef} className={className} aria-label={text} />
  );
}
