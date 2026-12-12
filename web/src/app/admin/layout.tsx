import type { Metadata } from "next";
import { THEME_SCRIPT } from "@/lib/theme";
import { fontVars } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  title: { default: "Admin · Basefit", template: "%s · Basefit admin" },
  robots: { index: false, follow: false },
};

/* The admin is its own root layout: English only, outside the /[lang] site. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <html lang="en" className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <div className="min-h-screen bg-paper [--admin-bar-h:56px]">{children}</div>
      </body>
    </html>
  );
}
