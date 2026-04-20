import Link from "next/link";
import { BracketLabel } from "@/components/ui/BracketLabel";

const LINKS: Record<string, { label: string; href: string }[]> = {
  "Platform": [
    { label: "Solutions",    href: "/solutions" },
    { label: "Discover",     href: "/discover"  },
    { label: "Book Demo",    href: "/book-demo" },
    { label: "Roadmap",      href: "/roadmap"   },
  ],
  "Company": [
    { label: "About",            href: "/about"    },
    { label: "Careers",          href: "/careers"  },
    { label: "Book a Demo",      href: "/book-demo" },
    { label: "Referral Program", href: "/referral" },
  ],
  "Legal": [
    { label: "Privacy Policy",   href: "/privacy" },
    { label: "Terms of Service", href: "/terms"   },
  ],
};

export function Footer() {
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
              [ AI Solutions Platform ]
            </span>
          </div>

          <p className="font-body text-xs text-text-secondary leading-relaxed max-w-xs">
            34+ ready-to-deploy AI solutions for Armenian and international businesses. Book a call. Get built.
          </p>

          <div className="font-mono text-[10px] text-text-muted leading-relaxed tracking-widest mt-auto">
            <div>40.1872° N</div>
            <div>44.5152° E</div>
            <div className="mt-1 text-text-muted/50">YEREVAN, AM</div>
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
            © {new Date().getFullYear()} INAI. ALL RIGHTS RESERVED.
          </span>
        </div>
      </div>
    </footer>
  );
}
