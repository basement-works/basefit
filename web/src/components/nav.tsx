"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Wordmark } from "./brand";
import { site } from "@/lib/site";

const LINKS = [
  ["Features", "#features"],
  ["Recovery", "#recovery"],
  ["Safety", "#safety"],
] as const;

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className="fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300"
      style={{
        height: "var(--nav-h)",
        background: scrolled ? "color-mix(in srgb, var(--bg) 78%, transparent)" : "transparent",
        backdropFilter: scrolled ? "saturate(1.4) blur(14px)" : "none",
        WebkitBackdropFilter: scrolled ? "saturate(1.4) blur(14px)" : "none",
        borderBottom: `1px solid ${scrolled ? "var(--line)" : "transparent"}`,
      }}
    >
      <nav aria-label="Main" className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <a href="#top" aria-label="Basefit, back to top" className="rounded-lg">
          <Wordmark />
        </a>
        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <a href={href} className="rounded-full px-3.5 py-2 text-[14px] text-muted transition-colors duration-200 hover:text-ink">
                {label}
              </a>
            </li>
          ))}
        </ul>
        <a href={site.download} className="btn btn-primary !h-9 !px-4 !text-[14px]">
          <Download size={15} strokeWidth={2.2} aria-hidden />
          Download
        </a>
      </nav>
    </header>
  );
}
