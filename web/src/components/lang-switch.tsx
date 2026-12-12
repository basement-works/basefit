"use client";

import Link from "next/link";
import { Flag } from "./flag";
import { LOCALES, localePath, type Locale } from "@/lib/i18n";

const NAMES: Record<Locale, string> = { en: "English", id: "Bahasa Indonesia" };

/** EN | ID segmented switch. Remembers the choice in the "lang" cookie (read by the proxy). */
export function LangSwitch({ lang, path, className = "", size = "sm" }: { lang: Locale; path: string; className?: string; size?: "sm" | "lg" }) {
  const big = size === "lg";
  return (
    <div role="group" aria-label="Language" className={`flex items-center gap-0.5 rounded-lg border border-line bg-paper-2/60 p-0.5 ${className}`}>
      {LOCALES.map((l) => {
        const on = l === lang;
        return (
          <Link
            key={l}
            href={localePath(l, path)}
            hrefLang={l}
            lang={l}
            aria-current={on ? "true" : undefined}
            aria-label={NAMES[l]}
            title={NAMES[l]}
            onClick={() => {
              document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md font-mono font-medium uppercase ${big ? "h-11 text-[13px]" : "h-7 px-2 text-[11.5px]"} ${
              on ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line),0_1px_2px_rgb(0_0_0/0.06)]" : "text-muted hover:text-ink"
            }`}
          >
            <Flag lang={l} />
            {l}
          </Link>
        );
      })}
    </div>
  );
}
