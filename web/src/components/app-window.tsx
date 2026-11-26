import { FolderGit2, Gauge, LayoutGrid, LifeBuoy, Package, PieChart, Search, Settings2, Smartphone, Sparkles, type LucideIcon } from "lucide-react";
import { LogoMark } from "./brand";

/*
 * A faithful, vector recreation of Basefit's Storage screen. Everything is sized in `em`
 * against a font-size derived from the container width, so it scales like an image
 * but stays razor sharp at any DPI. Always dark — it is a picture of the app.
 */

const C = {
  bg: "#262624",
  panel: "#1f1e1d",
  raised: "#30302e",
  line: "#3a3936",
  ink: "#f5f4ef",
  ink2: "#c8c6bd",
  muted: "#9c9a92",
  faint: "#6f6d67",
  accent: "#d97757",
  amber: "#e2a356",
  amberSoft: "#3a2e1e",
};
const RANK = ["#ff6369", "#ff8b3e", "#ffc53d", "#bde56c", "#3dd68c", "#0bd8b6", "#52a9ff", "#849dff"];

const NAV: [string, LucideIcon][] = [
  ["Overview", LayoutGrid],
  ["Storage", Gauge],
  ["Clean up", Sparkles],
  ["Apps", Package],
  ["Space Lens", PieChart],
  ["Projects", FolderGit2],
  ["Devices", Smartphone],
  ["Recovery", LifeBuoy],
];

const TOTAL = 174;
const SEGMENTS = [66, 33.5, 18.7, 16.9, 16, 6.2, 3.1, 2.7]; // GB, ranked
const ROWS: [string, string, number, string | null][] = [
  ["App data & caches", "Browser, chat and dev-tool caches and settings.", 66, "Clean"],
  ["Windows", "System files, drivers and update backups.", 33.5, "Clean up"],
  ["Page & hibernation files", "Virtual memory, managed by Windows.", 18.7, null],
  ["Shared app data", "Launchers, antivirus definitions and package caches.", 16.9, "Explore"],
  ["Installed apps", "Programs in Program Files and the Store.", 16, "Review"],
];

function Ring() {
  const r = 46;
  const c = 2 * Math.PI * r;
  const gap = 1.2;
  // Where each segment starts along the ring, as a fraction of the circle.
  const starts = SEGMENTS.map((_, i) => SEGMENTS.slice(0, i).reduce((a, b) => a + b, 0) / TOTAL);
  return (
    <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
      <circle cx="60" cy="60" r={r} fill="none" stroke={C.line} strokeWidth="7" />
      {SEGMENTS.map((gb, i) => {
        const len = Math.max(0, (gb / TOTAL) * c - gap);
        return (
          <circle
            key={i}
            className="ring-seg"
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={RANK[i]}
            strokeWidth="7"
            // Each segment starts at its own angle; hidden = the whole dash parked past the path's end.
            transform={`rotate(${starts[i] * 360} 60 60)`}
            strokeDasharray={`${len} ${c}`}
            strokeDashoffset={0}
            style={{ "--i": i, "--len": `${len}` } as React.CSSProperties}
          />
        );
      })}
    </svg>
  );
}

export function AppWindow() {
  const used = SEGMENTS.reduce((a, b) => a + b, 0);
  return (
    <div className="[container-type:inline-size]">
      <div
        className="relative flex aspect-[16/10] overflow-hidden rounded-[1.4em] text-left select-none"
        style={{
          fontSize: "calc(100cqw / 112)",
          background: C.bg,
          color: C.ink,
          boxShadow: `0 0 0 1px ${C.line}, 0 2.4em 6em -1.6em rgb(0 0 0 / 0.55), 0 0.6em 1.6em -0.6em rgb(0 0 0 / 0.35)`,
        }}
      >
        {/* Sidebar */}
        <div className="flex w-[22em] shrink-0 flex-col" style={{ background: C.panel, borderRight: `1px solid ${C.line}` }}>
          <div className="flex h-[6em] items-center gap-[1em] px-[2em]">
            <LogoMark size={0} className="h-[2.4em] w-[2.4em]" />
            <span className="text-[1.7em] font-bold tracking-[-0.02em]">Basefit</span>
          </div>
          <div className="flex flex-col gap-[0.15em] px-[1.2em] pt-[1.2em]">
            {NAV.map(([label, Icon]) => {
              const active = label === "Storage";
              return (
                <div
                  key={label}
                  className="flex h-[3.2em] items-center gap-[1em] rounded-[0.8em] px-[1em]"
                  style={{ background: active ? "rgb(245 244 239 / 0.08)" : undefined, color: active ? C.ink : C.ink2 }}
                >
                  <Icon style={{ width: "1.6em", height: "1.6em", color: active ? C.ink : C.muted }} strokeWidth={1.6} />
                  <span className="flex-1 text-[1.35em]">{label}</span>
                  {label === "Recovery" && (
                    <span className="rounded-[0.3em] px-[0.4em] text-[0.95em] font-semibold tracking-wide" style={{ color: C.amber, boxShadow: `inset 0 0 0 1px ${C.amber}66` }}>
                      BETA
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-auto px-[1.2em] pb-[1.6em]">
            <div className="flex h-[3.2em] items-center gap-[1em] px-[1em]" style={{ color: C.ink2 }}>
              <Settings2 style={{ width: "1.6em", height: "1.6em", color: C.muted }} strokeWidth={1.6} />
              <span className="text-[1.35em]">Settings</span>
            </div>
          </div>
        </div>

        {/* Page */}
        <div className="min-w-0 flex-1 px-[4em] pt-[4.4em]">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[2.7em] leading-[1.2] font-semibold tracking-[-0.025em]">Storage</div>
              <div className="mt-[0.3em] text-[1.35em]" style={{ color: C.muted }}>
                What’s using each drive, and why.
              </div>
            </div>
            <div className="flex h-[3.6em] w-[24em] items-center gap-[0.9em] rounded-[0.8em] px-[1.2em]" style={{ border: `1px solid ${C.line}`, background: C.raised }}>
              <Search style={{ width: "1.5em", height: "1.5em", color: C.faint }} />
              <span className="flex-1 text-[1.3em]" style={{ color: C.faint }}>
                Search categories
              </span>
              <span className="rounded-[0.3em] px-[0.5em] text-[1em]" style={{ color: C.faint, border: `1px solid ${C.line}` }}>
                Ctrl F
              </span>
            </div>
          </div>

          {/* Health card */}
          <div data-reveal className="mt-[2.6em] flex items-center gap-[4em] rounded-[1.6em] p-[3em]" style={{ background: C.raised, border: `1px solid ${C.line}` }}>
            <div className="relative h-[22em] w-[22em] shrink-0">
              <Ring />
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="text-[1.2em]" style={{ color: C.muted }}>
                    Free
                  </div>
                  <div className="num text-[3.6em] leading-none font-semibold tracking-[-0.03em]">
                    {(TOTAL - used).toFixed(1)}
                    <span className="ml-[0.2em] text-[0.45em] font-medium" style={{ color: C.muted }}>
                      GB
                    </span>
                  </div>
                  <div className="mt-[0.5em] text-[1.1em]" style={{ color: C.faint }}>
                    of {TOTAL} GB
                  </div>
                </div>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <span className="inline-block rounded-[0.4em] px-[0.6em] py-[0.15em] text-[1.15em] font-medium" style={{ background: C.amberSoft, color: C.amber }}>
                Getting full
              </span>
              <div className="num mt-[0.6em] text-[2.3em] font-semibold tracking-[-0.02em]">
                {Math.round(used)} GB used <span style={{ color: C.muted }}>of {TOTAL} GB</span>
              </div>
              <div className="mt-[0.4em] text-[1.35em]" style={{ color: C.muted }}>
                Keeping 15% free helps updates and keeps the drive fast.
              </div>
              <div className="mt-[2em] flex h-[1.1em] gap-[0.2em] overflow-hidden rounded-full">
                {SEGMENTS.map((gb, i) => (
                  <div key={i} className="bar-grow h-full" style={{ width: `${(gb / TOTAL) * 100}%`, background: RANK[i], "--i": i } as React.CSSProperties} />
                ))}
              </div>
              <div className="mt-[2.4em] flex items-center gap-[2.4em]">
                <span className="rounded-[0.8em] px-[1.4em] py-[0.8em] text-[1.35em] font-medium" style={{ background: C.accent, color: "#fff" }}>
                  Find junk to clean
                </span>
                <span className="text-[1.35em]" style={{ color: C.ink2 }}>
                  Explore in Space Lens
                </span>
              </div>
            </div>
          </div>

          {/* Breakdown */}
          <div className="mt-[2.8em] mb-[1em] text-[1.25em] font-semibold" style={{ color: C.muted }}>
            What’s using space
          </div>
          <div className="overflow-hidden rounded-[1.4em]" style={{ background: C.raised, border: `1px solid ${C.line}` }}>
            {ROWS.map(([name, hint, gb, action], i) => (
              <div key={name} className="flex items-center gap-[2em] px-[2em] py-[1.4em]" style={{ borderTop: i ? `1px solid ${C.line}` : undefined }}>
                <span className="h-[0.9em] w-[0.9em] shrink-0 rounded-full" style={{ background: RANK[i] }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[1.4em] font-medium">{name}</div>
                  <div className="truncate text-[1.2em]" style={{ color: C.muted }}>
                    {hint}
                  </div>
                </div>
                <div className="h-[0.6em] w-[13em] overflow-hidden rounded-full" style={{ background: C.line }}>
                  <div className="bar-grow h-full rounded-full" style={{ width: `${(gb / SEGMENTS[0]) * 100}%`, background: RANK[i], "--i": i + 4 } as React.CSSProperties} />
                </div>
                <span className="num w-[6em] text-right text-[1.35em]" style={{ color: C.ink2 }}>
                  {gb.toFixed(1)} GB
                </span>
                <span className="w-[6.5em] text-right text-[1.3em]" style={{ color: action ? C.accent : "transparent" }}>
                  {action ?? "—"} {action && "→"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
