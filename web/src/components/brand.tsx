/** Bit's face on a flat terracotta tile — the same mark as the desktop app. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="8" fill="#c96442" />
      <circle cx="11.6" cy="14" r="2.1" fill="#fff" />
      <circle cx="20.4" cy="14" r="2.1" fill="#fff" />
      <path d="M10.6 19.4q5.4 5 10.8 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark size={size} />
      <span className="text-[15px] leading-none font-semibold tracking-[-0.01em]">Basefit</span>
    </span>
  );
}
