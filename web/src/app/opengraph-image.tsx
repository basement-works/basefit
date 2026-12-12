import { ImageResponse } from "next/og";

export const alt = "Basefit — Storage, kept healthy.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const EMBER = "linear-gradient(90deg, #ff8a3d, #ff4f6d 55%, #b14dff)";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fbfaf7", color: "#141417" }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "space-between", margin: "0 64px", padding: "64px 56px", borderLeft: "1px solid #e4e1d9", borderRight: "1px solid #e4e1d9" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <svg width="60" height="60" viewBox="0 0 32 32">
              <defs>
                <linearGradient id="e" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#ff8a3d" />
                  <stop offset="0.55" stopColor="#ff4f6d" />
                  <stop offset="1" stopColor="#b14dff" />
                </linearGradient>
              </defs>
              <rect width="32" height="32" rx="8" fill="#141417" />
              <rect x="8" y="8.5" width="9.5" height="4" rx="2" fill="url(#e)" />
              <rect x="8" y="14" width="16" height="4" rx="2" fill="#fff" />
              <rect x="8" y="19.5" width="16" height="4" rx="2" fill="#fff" />
            </svg>
            <span style={{ fontSize: 40, fontWeight: 600, letterSpacing: -1.5 }}>Basefit</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 100, fontWeight: 500, letterSpacing: -5, lineHeight: 1.02 }}>
              <span>Storage, kept&nbsp;</span>
              <span style={{ backgroundImage: EMBER, backgroundClip: "text", color: "transparent" }}>healthy.</span>
            </div>
            <span style={{ marginTop: 28, fontSize: 30, color: "#5f5e66" }}>For Windows 10 and 11 — and the devices you plug in.</span>
          </div>
        </div>
        <div style={{ height: 14, backgroundImage: EMBER }} />
      </div>
    ),
    size,
  );
}
