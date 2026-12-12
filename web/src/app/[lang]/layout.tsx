import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";
import { THEME_SCRIPT } from "@/lib/theme";
import { fontVars } from "@/lib/fonts";
import { getDict, hasLocale, LOCALES } from "@/lib/i18n";
import { site } from "@/lib/site";
import "../globals.css";

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = getDict(lang).meta;
  return {
    metadataBase: new URL(site.url),
    title: { default: t.title, template: "%s · Basefit" },
    description: t.description,
    applicationName: site.name,
    keywords: ["Windows", "disk cleanup", "storage", "file recovery", "Android cleaner", "PC cleaner"],
    alternates: { languages: { en: "/", id: "/id" } },
    openGraph: { type: "website", siteName: site.name, title: t.title, description: t.description, locale: lang === "id" ? "id_ID" : "en_US" },
    twitter: { card: "summary_large_image", title: t.title, description: t.description },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0f12" },
  ],
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <html lang={lang} className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a
          href="#main"
          className="fixed top-3 left-3 z-[100] -translate-y-16 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-on-ink transition-transform focus:translate-y-0"
        >
          {getDict(lang).nav.skip}
        </a>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
