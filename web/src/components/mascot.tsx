"use client";

import { useEffect, useId, useRef, useState } from "react";

export type Mood = "happy" | "meh" | "sad";

const INK = "#3a2219";

/** Pupils drift toward the pointer — farther away, a little more — capped to stay in the face. */
function useLook(ref: React.RefObject<HTMLSpanElement | null>) {
  const [look, setLook] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let raf = 0;
    let last: { x: number; y: number } | null = null;
    const apply = () => {
      raf = 0;
      const r = ref.current?.getBoundingClientRect();
      if (!r || !last) return;
      const dx = last.x - (r.left + r.width / 2);
      const dy = last.y - (r.top + r.height * 0.47);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 220);
      setLook({ x: (dx / d) * k * 2.3, y: (dy / d) * k * 1.9 });
    };
    const move = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const away = () => setLook({ x: 0, y: 0 });
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("mouseleave", away);
    window.addEventListener("blur", away);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("mouseleave", away);
      window.removeEventListener("blur", away);
    };
  }, [ref]);
  return look;
}

/** "Bit": a round drive with a face. Happy with room to spare, flat when filling, sweating when nearly full. */
export function Mascot({ mood, size = 48, className, label }: { mood: Mood; size?: number; className?: string; label?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const look = useLook(ref);
  const id = useId();
  const slow = mood === "sad" ? " bit-slow" : "";
  return (
    <span ref={ref} className={`inline-block shrink-0 ${className ?? ""}`} role="img" aria-label={label ?? `Bit, the Basefit mascot, looking ${mood === "happy" ? "happy" : mood === "meh" ? "unsure" : "worried"}`}>
      <svg width={size} height={size} viewBox="0 0 64 64" overflow="visible" className="block">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e48a6a" />
            <stop offset="1" stopColor="#c8603e" />
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="60" rx="15" ry="2.6" fill="currentColor" opacity="0.14" className={`bit-shadow${slow}`} />
        <g className={`bit-bob${slow}`} style={{ transformOrigin: "32px 56px" }}>
          <g style={{ transform: mood === "sad" ? "rotate(-4deg)" : "none", transformOrigin: "32px 34px", transition: "transform 500ms var(--ease-out)" }}>
            <circle cx="32" cy="32" r="24" fill={`url(#${id})`} />
            <circle cx="32" cy="32" r="18.5" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="1.6" />
            <ellipse cx="25" cy="17.5" rx="7" ry="3.2" fill="#fff" opacity="0.18" transform="rotate(-20 25 17.5)" />
            <circle cx="19.5" cy="37" r="3.4" fill="#ffb4a0" style={{ opacity: mood === "sad" ? 0.25 : 0.5, transition: "opacity 400ms ease" }} />
            <circle cx="44.5" cy="37" r="3.4" fill="#ffb4a0" style={{ opacity: mood === "sad" ? 0.25 : 0.5, transition: "opacity 400ms ease" }} />
            <g className="bit-blink" style={{ transformOrigin: "32px 30px" }}>
              <g style={{ transform: `translate(${look.x}px, ${look.y}px)`, transition: "transform 160ms var(--ease-soft)" }} fill={INK}>
                <ellipse cx="24.5" cy="30" rx="2.4" ry={mood === "happy" ? 3.1 : 2.9} />
                <ellipse cx="39.5" cy="30" rx="2.4" ry={mood === "happy" ? 3.1 : 2.9} />
                <circle cx="25.3" cy="28.9" r="0.85" fill="#fff" />
                <circle cx="40.3" cy="28.9" r="0.85" fill="#fff" />
              </g>
            </g>
            <g fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" style={{ opacity: mood === "sad" ? 1 : 0, transition: "opacity 300ms ease" }}>
              <path d="M20.5 24.5 L27 22.2" />
              <path d="M43.5 24.5 L37 22.2" />
            </g>
            <g fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round">
              {mood === "happy" && <path d="M26.5 38 q5.5 5.2 11 0" />}
              {mood === "meh" && <path d="M28 40 h8" />}
              {mood === "sad" && <path d="M27 42.5 q5 -4.4 10 0" />}
            </g>
          </g>
          {mood === "sad" && <path className="bit-drop" d="M50 14 q3 4.6 0 7.2 q-3 -2.6 0 -7.2z" fill="#9fd0f0" />}
        </g>
      </svg>
    </span>
  );
}
