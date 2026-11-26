import { ImageResponse } from "next/og";

export const alt = "Basefit — Storage, kept healthy.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "radial-gradient(70% 80% at 50% 0%, #f6e3d9, #faf9f5 70%)",
          color: "#141413",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="8.5" fill="#cf6a48" />
            <circle cx="11.6" cy="14" r="2.1" fill="#fff" />
            <circle cx="20.4" cy="14" r="2.1" fill="#fff" />
            <path d="M10.6 19.4q5.4 5 10.8 0" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
          <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>Basefit</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 112, fontWeight: 700, letterSpacing: -5, lineHeight: 1 }}>Storage,</span>
          <span style={{ fontSize: 112, fontWeight: 700, letterSpacing: -5, lineHeight: 1.05, color: "#7a7973" }}>kept healthy.</span>
          <span style={{ marginTop: 32, fontSize: 30, color: "#64635d" }}>For Windows 10 and 11 — and the devices you plug in.</span>
        </div>
      </div>
    ),
    size,
  );
}
