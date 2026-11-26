import { useId } from "react";

/** Bit's face on the terracotta tile — the same mark as the desktop app. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d97757" />
          <stop offset="1" stopColor="#c8603e" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8.5" fill={`url(#${id})`} />
      <circle cx="11.6" cy="14" r="2.1" fill="#fff" />
      <circle cx="20.4" cy="14" r="2.1" fill="#fff" />
      <path d="M10.6 19.4q5.4 5 10.8 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 24 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-[17px] leading-none font-bold tracking-[-0.025em]">Basefit</span>
    </span>
  );
}
