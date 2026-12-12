"use client";

import { useEffect, useState } from "react";
import { Wordmark } from "./brand";
import { site } from "@/lib/site";

const LINKS = [
  ["Features", "#features"],
  ["Recovery", "#recovery"],
  ["Safety", "#safety"],
  ["GitHub", site.github],
] as const;

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-200 ${scrolled ? "border-line bg-bg/85 backdrop-blur-md" : "border-transparent bg-bg"}`}
      style={{ height: "var(--nav-h)" }}
    >
      <nav aria-label="Main" className="mx-auto flex h-full max-w-[1120px] items-center justify-between px-5 sm:px-8">
        <a href="#top" aria-label="Basefit, back to top" className="rounded-md">
          <Wordmark />
        </a>
        <div className="flex items-center gap-1 sm:gap-2">
          <ul className="hidden items-center md:flex">
            {LINKS.map(([label, href]) => (
              <li key={label}>
                <a href={href} className="rounded-md px-3 py-2 text-[14px] text-muted transition-colors duration-150 hover:text-ink">
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <a href={site.download} className="btn btn-primary !h-9 !px-3.5">
            Download
          </a>
        </div>
      </nav>
    </header>
  );
}
