"use client";

import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";
import { useT } from "@/lib/i18n";

export function Footer() {
  const t = useT();

  const LINKS: Record<string, { label: string; href: string }[]> = {
    [t("footer.sections.platform")]: [
      { label: t("footer.links.solutions"), href: "/solutions" },
      { label: t("footer.links.discover"),  href: "/discover"  },
      { label: t("footer.links.bookDemo"),  href: "/book-demo" },
      { label: t("footer.links.roadmap"),   href: "/roadmap"   },
    ],
    [t("footer.sections.company")]: [
      { label: t("footer.links.about"),    href: "/about"    },
      { label: t("footer.links.careers"),  href: "/careers"  },
      { label: t("footer.links.bookADemo"), href: "/book-demo" },
      { label: t("footer.links.referral"), href: "/referral" },
    ],
    [t("footer.sections.legal")]: [
      { label: t("footer.links.privacy"), href: "/privacy" },
      { label: t("footer.links.terms"),   href: "/terms"   },
    ],
  };

  return (
    <footer className="border-t border-bg-border bg-bg-base">
      <div className="max-w-7xl mx-auto px-6 py-12 md:py-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-12">
        {/* Brand col */}
        <div className="sm:col-span-2 lg:col-span-2 flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <span className="font-display text-2xl font-black tracking-[0.3em] text-text-primary uppercase">
              INAI
            </span>
            <span className="font-mono text-[10px] tracking-[0.25em] text-text-muted uppercase">
              [ {t("footer.tagline")} ]
            </span>
          </div>

          <p className="font-body text-xs text-text-secondary leading-relaxed max-w-xs">
            {t("footer.description")}
          </p>

          <div className="font-mono text-[10px] text-text-muted leading-relaxed tracking-widest mt-auto">
            <div>40.1872° N</div>
            <div>44.5152° E</div>
            <div className="mt-1 text-text-muted/50">{t("footer.coords")}</div>
          </div>
        </div>

        {/* Link columns */}
        {Object.entries(LINKS).map(([section, links]) => (
          <div key={section} className="flex flex-col gap-4">
            <BracketLabel variant="default" className="text-[9px]">
              {section}
            </BracketLabel>
            <ul className="flex flex-col gap-3">
              {links.map(({ label, href }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="font-mono text-xs text-text-secondary hover:text-text-primary transition-colors duration-200 tracking-wide"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Bottom bar */}
      <div className="border-t border-bg-border/50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <span className="font-mono text-[10px] text-text-muted tracking-widest">
            © {new Date().getFullYear()} INAI. {t("footer.copyright")}
          </span>
        </div>
      </div>
    </footer>
  );
}
