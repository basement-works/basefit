import type { CSSProperties } from "react";
import { EMBER } from "./brand";
import type { Dict } from "@/lib/i18n";

/*
 * A drive drawn as isometric layers, one per kind of data, with callouts.
 * It plays one 8-second loop that tells what Basefit does:
 *   scan  — a line reads each layer, top to bottom
 *   clean — dust lifts off the layers and the stack settles tighter
 *   freed — the lit top layer rises with a sheen; the caption says so
 * All timing lives in globals.css (".ds-*"); --i staggers per layer.
 */

const CX = 500;
const W = 176; // half-width of a layer's top face
const H = 102; // half-height of a layer's top face (isometric ratio)
const T = 20; // layer thickness
const GAP = 44;
const TOP = 132;

type Callout = { tag: string; text: string; size: string; side: "left" | "right"; lit?: boolean };

/** How far each layer drops while the stack settles, and rises when it's freed (top first). */
const SETTLE = [34, 24, 15, 7, 0];
const LIFT = [26, 12, 7, 3, 0];

const motion = (i: number) => ({ "--settle": SETTLE[i], "--lift": LIFT[i], "--i": i }) as CSSProperties;

const pts = (p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(" ");

/** Spots on a top face (unit-square coordinates) where dust lifts off. */
const DUST: [number, number, number][] = [
  [-0.35, 0.1, 0],
  [0.2, -0.3, 1],
  [0.35, 0.25, 2],
  [-0.05, 0.4, 3],
];

function Layer({ i, lit }: { i: number; lit?: boolean }) {
  const y = TOP + i * GAP;
  const top = pts([
    [CX, y - H],
    [CX + W, y],
    [CX, y + H],
    [CX - W, y],
  ]);
  const left = pts([
    [CX - W, y],
    [CX, y + H],
    [CX, y + H + T],
    [CX - W, y + T],
  ]);
  const right = pts([
    [CX, y + H],
    [CX + W, y],
    [CX + W, y + T],
    [CX, y + H + T],
  ]);
  // Maps the unit square onto the top face, so flat artwork lies on it.
  const onFace = `matrix(${W / 2} ${H / 2} ${-W / 2} ${H / 2} ${CX} ${y})`;
  const grey = (fill: string) => ({ fill: `var(${fill})`, stroke: "var(--ds-edge)" });

  return (
    <g className="layer" style={{ "--i": 4 - i } as CSSProperties}>
      <g className={lit ? "ds-lit" : "ds-layer"} style={motion(i)}>
        {lit ? (
          <>
            <polygon points={left} fill="#7a2d8f" />
            <polygon points={right} fill="#4b1f7a" />
            <polygon points={top} fill="url(#ember-face)" />
            <clipPath id="lit-face">
              <polygon points={top} />
            </clipPath>
            <g clipPath="url(#lit-face)">
              <rect className="ds-sheen" x={CX - W - 160} y={y - H} width="150" height={2 * H} fill="url(#sheen)" />
            </g>
            <g transform={`${onFace} scale(0.055) translate(-16 -16)`}>
              <rect x="8" y="8.5" width="9.5" height="4" rx="2" fill="#fff" fillOpacity="0.95" />
              <rect x="8" y="14" width="16" height="4" rx="2" fill="#fff" fillOpacity="0.95" />
              <rect x="8" y="19.5" width="16" height="4" rx="2" fill="#fff" fillOpacity="0.95" />
            </g>
          </>
        ) : (
          <>
            <polygon points={left} style={grey("--ds-left")} strokeWidth="1" />
            <polygon points={right} style={grey("--ds-right")} strokeWidth="1" />
            <polygon points={top} style={grey("--ds-top")} strokeWidth="1" />
            <clipPath id={`face-${i}`}>
              <polygon points={top} />
            </clipPath>
            <g clipPath={`url(#face-${i})`}>
              {/* Scan: a band of ember light reads across the face. */}
              <rect className="ds-scan" x={CX - W - 70} y={y - H} width="70" height={2 * H} fill="url(#scan)" />
            </g>
            <polygon
              className="ds-march"
              points={pts([
                [CX, y - H * 0.62],
                [CX + W * 0.62, y],
                [CX, y + H * 0.62],
                [CX - W * 0.62, y],
              ])}
              fill="none"
              style={{ stroke: "var(--ds-edge)" }}
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            {/* Clean: dust lifts off the face and fades. */}
            {DUST.map(([u, v, k]) => (
              <rect
                key={k}
                className="ds-dust"
                style={{ "--k": k } as CSSProperties}
                x={CX + (u - v) * W - 3}
                y={y + (u + v) * H - 3}
                width="6"
                height="6"
                rx="1.5"
                fill={EMBER[k % 3]}
              />
            ))}
          </>
        )}
      </g>
    </g>
  );
}

function CalloutLabel({ c, i }: { c: Callout; i: number }) {
  const y = TOP + i * GAP + T / 2;
  const edge = c.side === "left" ? CX - W : CX + W;
  const end = c.side === "left" ? edge - 64 : edge + 64;
  // Geist Mono at 12.5px is ~7.6px a character; size the box to its text so nothing collides.
  const chars = c.tag.length + 3 + c.text.length + 2 + c.size.length;
  const boxW = Math.min(260, Math.max(236, Math.ceil(chars * 7.6 + 28)));
  const boxX = c.side === "left" ? end - boxW : end;
  const dotX = edge + (c.side === "left" ? -6 : 6);
  return (
    <g className="layer max-sm:hidden" style={{ "--i": 4 - i } as CSSProperties}>
      <g className={c.lit ? "ds-lit" : "ds-layer"} style={motion(i)}>
        {/* Dashes flow from the drive out to the label. */}
        <line className="flow" x1={dotX} y1={y} x2={end} y2={y} stroke={c.lit ? EMBER[1] : "var(--ds-lead)"} strokeWidth="1" strokeDasharray="3 4" />
        <circle className="ping" style={{ animationDelay: `${i * 0.45}s` } as CSSProperties} cx={dotX} cy={y} r="2.5" fill="none" stroke={c.lit ? EMBER[1] : "var(--ds-dot)"} strokeWidth="1" />
        <circle cx={dotX} cy={y} r="2.5" fill={c.lit ? EMBER[1] : "var(--ds-dot)"} />
        <rect x={boxX} y={y - 15} width={boxW} height="30" rx="6" style={{ fill: c.lit ? "var(--ds-lit-box)" : "var(--ds-box)", stroke: c.lit ? "none" : "var(--ds-box-line)" }} />
        <text x={boxX + 12} y={y + 4.5} className="font-mono" fontSize="12.5" style={{ fill: c.lit ? "var(--ds-box)" : "var(--ds-text)" }}>
          <tspan style={{ fill: c.lit ? EMBER[0] : "var(--ds-tag)" }}>[{c.tag}]</tspan> {c.text}
        </text>
        <text x={boxX + boxW - 12} y={y + 4.5} textAnchor="end" className="font-mono num" fontSize="12.5" style={{ fill: c.lit ? "var(--ds-box)" : "var(--ds-size)" }}>
          {c.size}
        </text>
      </g>
    </g>
  );
}

export function DriveStack({ t }: { t: Dict["stack"] }) {
  const layers: Callout[] = [
    { tag: t.freed, text: t.back, size: "12.4 GB", side: "right", lit: true },
    { tag: "01", text: t.caches, size: "66.0 GB", side: "left" },
    { tag: "02", text: t.windows, size: "33.5 GB", side: "right" },
    { tag: "03", text: t.apps, size: "16.0 GB", side: "left" },
    { tag: "04", text: t.downloads, size: "9.4 GB", side: "right" },
  ];
  const height = TOP + (layers.length - 1) * GAP + H + T + 24;
  return (
    <div>
      <svg viewBox={`0 0 1000 ${height}`} className="h-auto w-full overflow-visible" role="img" aria-label={t.label}>
        <defs>
          <linearGradient id="ember-face" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={EMBER[0]} />
            <stop offset="0.5" stopColor={EMBER[1]} />
            <stop offset="1" stopColor={EMBER[2]} />
          </linearGradient>
          <linearGradient id="scan" x1="0" y1="0" x2="1" y2="0.3">
            <stop offset="0" stopColor={EMBER[0]} stopOpacity="0" />
            <stop offset="0.7" stopColor={EMBER[1]} stopOpacity="0.28" />
            <stop offset="0.96" stopColor={EMBER[2]} stopOpacity="0.6" />
            <stop offset="1" stopColor={EMBER[2]} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fff" stopOpacity="0.45" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {layers.map((_, i) => layers.length - 1 - i).map((i) => (
          <Layer key={i} i={i} lit={layers[i].lit} />
        ))}
        {layers.map((c, i) => (
          <CalloutLabel key={c.tag} c={c} i={i} />
        ))}
      </svg>
      {/* What the loop is doing right now, in words. Plain HTML so it stays legible on phones. */}
      <p aria-hidden className="layer relative mx-auto mt-2 h-5 font-mono text-[12.5px] text-muted" style={{ "--i": 5 } as CSSProperties}>
        <span className="ds-status ds-status-scan">
          <span className="ds-blink text-e2">●</span> {t.scanning}
        </span>
        <span className="ds-status ds-status-clean">
          <span className="ds-blink text-e1">●</span> {t.cleaning}
        </span>
        <span className="ds-status ds-status-done text-ink">
          <span className="text-e2">✓</span> {t.done}
        </span>
      </p>
    </div>
  );
}
