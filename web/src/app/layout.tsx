import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { RevealObserver, SmoothScroll } from "@/components/motion";
import { site } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Basefit — Storage, kept healthy",
    template: "%s · Basefit",
  },
  description: site.description,
  applicationName: site.name,
  keywords: ["Windows", "disk cleanup", "storage", "file recovery", "Android cleaner", "PC cleaner"],
  openGraph: {
    type: "website",
    siteName: site.name,
    title: "Basefit — Storage, kept healthy",
    description: site.description,
  },
  twitter: {
    card: "summary_large_image",
    title: "Basefit — Storage, kept healthy",
    description: site.description,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf9f5" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1b1a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head>
        {/* Scroll reveals hide content only once we know JS will reveal it again. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        <a
          href="#main"
          className="fixed top-3 left-3 z-[100] -translate-y-16 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-bg transition-transform focus:translate-y-0"
        >
          Skip to content
        </a>
        {children}
        <SmoothScroll />
        <RevealObserver />
        <Analytics />
      </body>
    </html>
  );
}
