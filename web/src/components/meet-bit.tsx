"use client";

import { useState } from "react";
import { Mascot, type Mood } from "./mascot";

const MOODS: [Mood, string, string][] = [
  ["happy", "Plenty of room", "62% used"],
  ["meh", "Getting full", "88% used"],
  ["sad", "Almost full", "97% used"],
];

export function MeetBit() {
  const [mood, setMood] = useState<Mood>("happy");
  const current = MOODS.find((m) => m[0] === mood)!;
  return (
    <div className="flex flex-col items-center">
      <div className="relative grid h-[220px] w-[220px] place-items-center sm:h-[260px] sm:w-[260px]">
        <div aria-hidden className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(closest-side, color-mix(in srgb, var(--accent) 16%, transparent), transparent)" }} />
        <Mascot mood={mood} size={168} className="relative text-ink" />
      </div>
      <p className="num mt-2 h-5 text-[13px] text-muted" aria-live="polite">
        {current[1]} · {current[2]}
      </p>
      <div
        role="radiogroup"
        aria-label="Drive health"
        className="mt-6 inline-flex rounded-full border border-line bg-surface p-1"
        onKeyDown={(e) => {
          // Arrow keys move the choice, like a native radio group.
          const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const i = (MOODS.findIndex((m) => m[0] === mood) + step + MOODS.length) % MOODS.length;
          setMood(MOODS[i][0]);
          (e.currentTarget.children[i] as HTMLElement).focus();
        }}
      >
        {MOODS.map(([m, label]) => {
          const on = m === mood;
          return (
            <button
              key={m}
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => setMood(m)}
              className="relative rounded-full px-3.5 py-2 text-[13px] font-medium transition-[color,background-color,scale] duration-200 ease-out active:scale-[0.97] sm:px-4"
              style={{ background: on ? "var(--ink)" : "transparent", color: on ? "var(--bg)" : "var(--muted)" }}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
