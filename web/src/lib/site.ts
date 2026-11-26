export const site = {
  name: "Basefit",
  /** Set NEXT_PUBLIC_SITE_URL once the domain is decided; Vercel's production URL is used until then. */
  url:
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  tagline: "Storage, kept healthy.",
  description:
    "Basefit shows what’s filling your drives and why, then clears it — on your PC and on the phones, USB drives and SD cards you plug in. You review everything first.",
  version: "0.3.0",
  download: "https://github.com/basement-works/basefit/releases/latest",
  github: "https://github.com/basement-works/basefit",
  releases: "https://github.com/basement-works/basefit/releases",
};
