import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/* Home-screen icon: the mark on a full-bleed tile (iOS rounds the corners itself). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#141417" }}>
        <svg width="180" height="180" viewBox="0 0 32 32">
          <defs>
            <linearGradient id="e" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#ff8a3d" />
              <stop offset="0.55" stopColor="#ff4f6d" />
              <stop offset="1" stopColor="#b14dff" />
            </linearGradient>
          </defs>
          <rect x="8" y="8.5" width="9.5" height="4" rx="2" fill="url(#e)" />
          <rect x="8" y="14" width="16" height="4" rx="2" fill="#fff" />
          <rect x="8" y="19.5" width="16" height="4" rx="2" fill="#fff" />
        </svg>
      </div>
    ),
    size,
  );
}
