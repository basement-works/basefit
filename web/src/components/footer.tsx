import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { site } from "@/lib/site";
import { localePath, type Dict, type Locale } from "@/lib/i18n";

/* ------------------------------------------------------------------ footer */

export function Footer({ lang, t }: { lang: Locale; t: Dict["footer"] }) {
  const home = lang === "en" ? "" : `/${lang}`;
  const columns: [string, [string, string][]][] = [
    [t.product, [[t.features, `${home}/#features`], [t.app, `${home}/#app`], [t.recovery, `${home}/#recovery`], [t.safety, `${home}/#safety`]]],
    [t.resources, [[t.blog, localePath(lang, "/blog")], [t.changelog, localePath(lang, "/changelog")], [t.latest, site.download], [t.releases, site.releases]]],
    [t.project, [["GitHub", site.github], [t.issue, `${site.github}/issues`]]],
  ];
  return (
    <footer className="on-night bg-night text-night-ink">
      <div className="frame">
        <div className="grid gap-12 px-5 py-14 sm:px-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Wordmark tone="light" />
            <p className="mt-4 max-w-[22rem] text-[14px] leading-relaxed text-night-muted">{t.tagline}</p>
          </div>
          {columns.map(([title, links]) => (
            <div key={title}>
              <p className="label">{title}</p>
              <ul className="mt-4 space-y-2.5">
                {links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="text-[14px] text-night-ink/90 transition-colors hover:text-white">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-night-line px-5 py-6 sm:px-10">
          <p className="label">© 2026 Basement Works</p>
          <a href="#main" className="label transition-colors hover:text-white">
            {t.top}
          </a>
        </div>
      </div>
    </footer>
  );
}
