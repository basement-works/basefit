import { useId } from "react";

/*
 * The Basefit mark: three stacked layers of a drive. The top one is shorter and lit —
 * the room Basefit gives back. Built on a 32-unit grid so it stays crisp at 16px.
 */

export const EMBER = ["#ff8a3d", "#ff4f6d", "#b14dff"] as const;

/** The glyph alone (no tile), for use on any background. */
export function LogoGlyph({ gradientId, ink = "#fff" }: { gradientId: string; ink?: string }) {
  return (
    <>
      <rect x="8" y="8.5" width="9.5" height="4" rx="2" fill={`url(#${gradientId})`} />
      <rect x="8" y="14" width="16" height="4" rx="2" fill={ink} />
      <rect x="8" y="19.5" width="16" height="4" rx="2" fill={ink} />
    </>
  );
}

export function EmberGradient({ id }: { id: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor={EMBER[0]} />
      <stop offset="0.55" stopColor={EMBER[1]} />
      <stop offset="1" stopColor={EMBER[2]} />
    </linearGradient>
  );
}

export function LogoMark({ size = 24, className, tile = "#141417" }: { size?: number; className?: string; tile?: string }) {
  const id = useId();
  return (
    <svg width={size || undefined} height={size || undefined} viewBox="0 0 32 32" aria-hidden className={className}>
      <defs>
        <EmberGradient id={id} />
      </defs>
      <rect width="32" height="32" rx="8" fill={tile} />
      <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#fff" strokeOpacity="0.08" />
      <LogoGlyph gradientId={id} />
    </svg>
  );
}

export function Wordmark({ size = 22, tone = "dark" }: { size?: number; tone?: "dark" | "light" }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className={`text-[16px] leading-none font-semibold tracking-[-0.03em] ${tone === "light" ? "text-white" : "text-ink"}`}>Basefit</span>
    </span>
  );
}
