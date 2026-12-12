import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { RELEASES, type ChangeKind } from "@/lib/changelog";
import { formatDateFor, getDict, hasLocale } from "@/lib/i18n";
import { site } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[lang]/changelog">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: "Changelog",
    description: getDict(lang).meta.changelogDescription,
    alternates: { languages: { en: "/changelog", id: "/id/changelog" } },
  };
}

const KIND: Record<ChangeKind, string> = {
  new: "text-e2 border-e2/30 bg-e2/[0.07]",
  improved: "text-e3 border-e3/30 bg-e3/[0.07]",
  fixed: "text-[#16a34a] border-[#16a34a]/30 bg-[#16a34a]/[0.07]",
};

export default async function ChangelogPage({ params }: PageProps<"/[lang]/changelog">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = getDict(lang);
  const c = t.changelog;
  const latest = RELEASES.find((r) => r.version);

  return (
    <>
      <Nav lang={lang} t={t.nav} />
      <main id="main" tabIndex={-1} className="pt-[var(--nav-h)] outline-none">
        <div className="frame">
          <header className="grid border-b border-line md:grid-cols-2">
            <div className="px-5 pt-16 pb-10 sm:px-10 sm:pt-24">
              <p className="label">{c.label}</p>
              <h1 className="mt-6 text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.05em]">
                {c.title[0]}
                <span className="ember-text">{c.title[1]}</span>
                {c.title[2]}
              </h1>
            </div>
            <div className="flex flex-col items-start justify-end gap-5 px-5 pb-10 sm:px-10">
              <p className="max-w-[30rem] text-[16px] leading-relaxed text-muted text-pretty">{c.lede}</p>
              <a href={site.releases} className="btn btn-secondary">
                {c.all} <ArrowUpRight size={15} aria-hidden />
              </a>
            </div>
          </header>

          <ol>
            {RELEASES.map((r, i) => {
              const isLatest = r === latest;
              const id = r.version ? `v${r.version}` : "unreleased";
              return (
                <li key={id} id={id} className={`grid md:grid-cols-[280px_1fr] ${i ? "border-t border-line" : ""}`}>
                  {/* Version rail: sticks while the notes scroll past. */}
                  <div className="relative border-line px-5 pt-10 sm:px-10 md:border-r md:pb-14">
                    <div className="md:sticky md:top-[calc(var(--nav-h)+2.5rem)]">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className={`size-2.5 rounded-full ${r.version ? (isLatest ? "bg-e2 shadow-[0_0_0_4px_color-mix(in_srgb,var(--e2)_18%,transparent)]" : "bg-line-strong") : "border border-dashed border-faint"}`}
                        />
                        <a href={`#${id}`} className="font-mono text-[22px] font-medium tracking-[-0.02em] text-ink hover:underline hover:decoration-line-strong hover:underline-offset-4">
                          {r.version ? `v${r.version}` : c.unreleased}
                        </a>
                      </div>
                      <p className="label mt-2 pl-[22px]">
                        <time dateTime={r.date}>{formatDateFor(lang, r.date)}</time>
                        {isLatest && <span className="ml-2 rounded border border-e2/30 px-1.5 py-px text-e2">{c.latest}</span>}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 pt-6 pb-12 sm:px-10 md:pt-10 md:pb-14">
                    <h2 className="text-[clamp(1.5rem,2.6vw,2rem)] leading-[1.1] font-semibold tracking-[-0.035em] text-balance">{r.title[lang]}</h2>
                    <p className="mt-3 max-w-[40rem] text-[16px] leading-relaxed text-muted text-pretty">{r.summary[lang]}</p>
                    <ul className="mt-8 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                      {r.changes.map((ch, k) => (
                        <li key={k} className="flex items-start gap-4 px-4 py-4 sm:px-5">
                          <span className={`mt-px w-[92px] shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 text-center font-mono text-[11.5px] ${KIND[ch.kind]}`}>{c.kinds[ch.kind]}</span>
                          <p className="text-[14.5px] leading-relaxed text-ink-2 text-pretty">{ch.text[lang]}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </main>
      <Footer lang={lang} t={t.footer} />
    </>
  );
}
