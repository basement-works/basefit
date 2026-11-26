import { Check, Smartphone } from "lucide-react";

/* Small, quiet product illustrations for the feature cards. Theme-aware, purely decorative. */

const R = ["var(--r0)", "var(--r1)", "var(--r2)", "var(--r3)", "var(--r4)", "var(--r5)", "var(--r6)", "var(--r7)"];

export function StorageMini() {
  const parts: [string, number][] = [
    ["App caches", 38],
    ["Windows", 19],
    ["Page files", 11],
    ["Shared data", 10],
    ["Apps", 9],
    ["Downloads", 6],
    ["Media", 4],
  ];
  return (
    <div aria-hidden>
      <div className="flex h-3 gap-[3px] overflow-hidden rounded-full">
        {parts.map(([, pct], i) => (
          <div key={i} className="bar-grow h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${pct}%`, background: R[i], "--i": i } as React.CSSProperties} />
        ))}
        <div className="h-full flex-1 rounded-r-full bg-sunken" />
      </div>
      <ul className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
        {parts.map(([name, pct], i) => (
          <li key={name} className="flex items-center gap-2 text-[13px]">
            <span className="size-2 shrink-0 rounded-full" style={{ background: R[i] }} />
            <span className="truncate text-ink-2">{name}</span>
            <span className="num ml-auto text-faint">{pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CleanMini() {
  const rows: [string, string, boolean][] = [
    ["Temporary files", "4.2 GB", true],
    ["Browser caches", "2.8 GB", true],
    ["Update leftovers", "1.6 GB", true],
    ["Old installers", "940 MB", false],
  ];
  return (
    <ul aria-hidden className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg">
      {rows.map(([name, size, on]) => (
        <li key={name} className="flex items-center gap-3 px-4 py-3 text-[13px]">
          <span className={`grid size-4 shrink-0 place-items-center rounded-[5px] ${on ? "bg-accent text-white" : "border border-line-strong"}`}>{on && <Check size={11} strokeWidth={3} />}</span>
          <span className="flex-1 truncate text-ink-2">{name}</span>
          <span className="num text-muted">{size}</span>
        </li>
      ))}
    </ul>
  );
}

export function AppsMini() {
  const apps: [string, string, number, number][] = [
    ["Design suite", "D", 2.4, 28],
    ["Code editor", "C", 1.1, 210],
    ["Game launcher", "G", 0.86, 150],
  ];
  return (
    <ul aria-hidden className="space-y-3">
      {apps.map(([name, letter, gb, hue], i) => (
        <li key={name} className="flex items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-[9px] text-[13px] font-semibold" style={{ background: `oklch(0.9 0.05 ${hue})`, color: `oklch(0.42 0.09 ${hue})` }}>
            {letter}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex justify-between text-[13px]">
              <span className="truncate text-ink-2">{name}</span>
              <span className="num text-muted">{gb} GB</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sunken">
              <div className="bar-grow h-full rounded-full" style={{ width: `${(gb / 2.4) * 100}%`, background: R[i], "--i": i } as React.CSSProperties} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function LensMini() {
  const dirs: [string, number][] = [
    ["Videos", 100],
    ["AppData", 72],
    ["Downloads", 48],
    ["Projects", 31],
    ["Pictures", 19],
  ];
  return (
    <ul aria-hidden className="space-y-2">
      {dirs.map(([name, w], i) => (
        <li key={name} className="relative h-8 overflow-hidden rounded-lg bg-sunken">
          <div className="bar-grow absolute inset-y-0 left-0 rounded-lg" style={{ width: `${w}%`, background: `color-mix(in srgb, ${R[i]} 26%, transparent)`, "--i": i } as React.CSSProperties} />
          <span className="relative flex h-full items-center px-3 text-[12.5px] text-ink-2">{name}</span>
        </li>
      ))}
    </ul>
  );
}

export function ProjectsMini() {
  const items: [string, string][] = [
    ["node_modules", "1.4 GB"],
    [".next", "612 MB"],
    ["target", "2.1 GB"],
    ["vendor", "380 MB"],
    ["__pycache__", "42 MB"],
  ];
  return (
    <ul aria-hidden className="flex flex-wrap gap-2">
      {items.map(([name, size]) => (
        <li key={name} className="inline-flex h-8 items-center gap-2 rounded-full border border-line bg-bg px-3 text-[12.5px]">
          <span className="font-mono text-ink-2">{name}</span>
          <span className="num text-faint">{size}</span>
        </li>
      ))}
    </ul>
  );
}

export function DevicesMini() {
  return (
    <div aria-hidden className="flex items-end justify-center gap-6">
      <div className="relative h-[200px] w-[104px] rounded-[22px] border border-line-strong bg-bg p-2 shadow-soft">
        <div className="flex h-full flex-col rounded-[15px] bg-sunken p-3">
          <Smartphone size={14} className="text-muted" />
          <div className="mt-auto">
            <div className="num text-[15px] font-semibold tracking-tight">41.6 GB</div>
            <div className="text-[10px] text-muted">free of 128 GB</div>
            <div className="mt-2 flex h-1.5 gap-[2px] overflow-hidden rounded-full">
              {[34, 18, 9, 6].map((w, i) => (
                <div key={i} className="bar-grow h-full" style={{ width: `${w}%`, background: R[i], "--i": i } as React.CSSProperties} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="mb-2 h-[120px] w-[64px] rounded-[10px] border border-line-strong bg-bg p-1.5">
        <div className="flex h-full flex-col justify-end rounded-[6px] bg-sunken p-1.5">
          <div className="h-1 w-full rounded-full bg-line">
            <div className="h-full w-2/3 rounded-full" style={{ background: R[4] }} />
          </div>
        </div>
      </div>
    </div>
  );
}
