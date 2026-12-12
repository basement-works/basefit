import type { Locale } from "@/lib/i18n";

/*
 * Small SVG flags for the language switch. Drawn instead of emoji because Windows
 * shows flag emoji as bare letters.
 */
export function Flag({ lang, className = "" }: { lang: Locale; className?: string }) {
  return (
    <svg viewBox="0 0 60 40" aria-hidden className={`h-[11px] w-[16.5px] shrink-0 overflow-hidden rounded-[2px] shadow-[0_0_0_0.5px_rgb(0_0_0/0.18)] ${className}`}>
      {lang === "id" ? (
        <>
          <rect width="60" height="20" fill="#ce1126" />
          <rect y="20" width="60" height="20" fill="#fff" />
        </>
      ) : (
        <>
          <rect width="60" height="40" fill="#012169" />
          <path d="M0 0 60 40M60 0 0 40" stroke="#fff" strokeWidth="8" />
          <path d="M0 0 60 40M60 0 0 40" stroke="#c8102e" strokeWidth="3" />
          <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="12" />
          <path d="M30 0v40M0 20h60" stroke="#c8102e" strokeWidth="7" />
        </>
      )}
    </svg>
  );
}
