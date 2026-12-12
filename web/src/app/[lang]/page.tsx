import type { CSSProperties, ReactNode } from "react";
import {
  ArrowRight,
  Download,
  FileWarning,
  FolderGit2,
  Gauge,
  HardDrive,
  History,
  MonitorCog,
  Package,
  PieChart,
  ScanSearch,
  Smartphone,
  Sparkles,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Nav } from "@/components/nav";
import { AppWindow } from "@/components/app-window";
import { DriveStack } from "@/components/drive-stack";
import { PauseOffscreen } from "@/components/pause-offscreen";
import { LogoMark } from "@/components/brand";
import { Footer } from "@/components/footer";
import { LatestPosts } from "@/components/blog/latest-posts";
import { site } from "@/lib/site";
import { getDict, hasLocale, type Dict, type Locale } from "@/lib/i18n";
import { notFound } from "next/navigation";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = getDict(lang);
  return (
    <>
      <Nav lang={lang} t={t.nav} />
      <main id="main" tabIndex={-1} className="overflow-x-clip outline-none">
        <Hero t={t} />
        <Facts t={t.facts} />
        <Features t={t.features} />
        <div className="on-night bg-night text-night-ink">
          <Inside t={t.inside} />
          <Recovery t={t.recovery} />
        </div>
        <Safety t={t.safety} />
        <LatestPosts lang={lang as Locale} t={t.blog} />
        <Closing t={t.closing} />
      </main>
      <Footer lang={lang} t={t.footer} />
    </>
  );
}

/* --------------------------------------------------------------- helpers */

function SectionHead({ n, id, title, children, night }: { n: string; id: string; title: ReactNode; children?: ReactNode; night?: boolean }) {
  return (
    <div className={`grid border-b md:grid-cols-2 ${night ? "border-night-line" : "border-line"}`}>
      <div className="px-5 pt-14 pb-10 sm:px-10 sm:pt-20">
        <p className="label">{n}</p>
        <h2 id={id} className="mt-6 text-[clamp(2rem,4.4vw,3.25rem)] leading-[1.06] font-semibold tracking-[-0.04em] text-balance">
          {title}
        </h2>
      </div>
      {children && (
        <div className="flex items-end px-5 pb-10 sm:px-10">
          <p className={`max-w-[30rem] text-[16px] leading-relaxed text-pretty ${night ? "text-night-muted" : "text-muted"}`}>{children}</p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------- hero */

function Hero({ t }: { t: Dict }) {
  return (
    <section id="top" aria-labelledby="hero-title" className="pt-[var(--nav-h)]">
      <div className="frame px-5 pt-20 sm:px-10 sm:pt-32 lg:pt-36">
        <div className="text-center">
          <a href="#recovery" className="enter chip transition-colors hover:border-faint" style={d(0)}>
            <span className="pulse size-1.5 rounded-full bg-[#22c55e]" aria-hidden />
            {t.hero.chip[0]} <span className="text-faint">/</span> {t.hero.chip[1]}
          </a>

          <h1 id="hero-title" className="enter mx-auto mt-7 max-w-[13ch] text-[clamp(2.6rem,7vw,5rem)] leading-[1.02] font-semibold tracking-[-0.05em] text-balance" style={d(60)}>
            {t.hero.title[0]}
            <span className="ember-text">{t.hero.title[1]}</span>
            {t.hero.title[2]}
          </h1>

          <p className="enter mx-auto mt-6 max-w-[33rem] text-[17px] leading-relaxed text-muted text-pretty" style={d(120)}>
            {t.hero.lede}
          </p>

          <div className="enter mt-9 flex flex-wrap items-center justify-center gap-3" style={d(180)}>
            <a href={site.download} className="btn btn-primary !h-11 !px-5">
              <Download size={16} aria-hidden />
              {t.hero.download}
            </a>
            <a href="#features" className="btn btn-secondary !h-11 !px-5">
              {t.hero.tour}
            </a>
          </div>
        </div>

        <div className="mx-auto mt-12 max-w-[980px] pb-10 sm:mt-16">
          <PauseOffscreen>
            <DriveStack t={t.stack} />
          </PauseOffscreen>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- facts */

function Facts({ t }: { t: Dict["facts"] }) {
  const facts = t.items.map(([k, v]) => [k, v || `v${site.version}`] as const);
  return (
    <section aria-label={t.label} className="border-y border-line">
      <ul className="frame grid grid-cols-2 md:grid-cols-4">
        {facts.map(([k, v], i) => (
          <li key={k} className={`px-5 py-6 sm:px-10 ${i % 2 ? "border-l border-line" : ""} ${i === 2 ? "md:border-l" : ""} ${i > 1 ? "border-t border-line md:border-t-0" : ""}`}>
            <p className="label">{k}</p>
            <p className="mt-1.5 text-[15px] font-medium">{v}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------------------------------------------------------- features */

const FEATURE_ICONS: LucideIcon[] = [Gauge, Sparkles, Package, PieChart, FolderGit2, Smartphone];

function Features({ t }: { t: Dict["features"] }) {
  return (
    <section aria-labelledby="features">
      <div className="frame">
        <SectionHead n="001" id="features" title={t.title}>
          {t.lede}
        </SectionHead>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
          {t.items.map(([title, body], i) => {
            const Icon = FEATURE_ICONS[i];
            return (
            <li
              key={title}
              className={`group border-line px-5 py-10 sm:px-10 ${i > 0 ? "border-t" : ""} ${i === 1 ? "sm:border-t-0" : ""} ${i === 2 ? "lg:border-t-0" : ""} ${i % 2 ? "sm:border-l" : ""} ${i % 3 ? "lg:border-l" : "lg:border-l-0"}`}
            >
              <div className="flex items-center justify-between">
                <span className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-ink-2">
                  <Icon size={17} strokeWidth={1.75} aria-hidden />
                </span>
                <span className="label">[{String(i + 1).padStart(2, "0")}]</span>
              </div>
              <h3 className="mt-8 text-[16px] font-medium tracking-[-0.01em]">{title}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted text-pretty">{body}</p>
            </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ inside */

function Inside({ t }: { t: Dict["inside"] }) {
  const current = t.tools[1];
  const beta = t.tools[7];
  return (
    <section aria-labelledby="app" className="border-t border-night-line">
      <div className="frame">
        <SectionHead n="002" id="app" title={t.title} night>
          {t.lede}
        </SectionHead>
        <div className="grid lg:grid-cols-[220px_1fr]">
          <ul className="hidden border-r border-night-line px-6 py-10 lg:block" aria-label={t.pages}>
            {t.tools.map((tool) => (
              <li key={tool} className={`flex items-center gap-3 py-1.5 font-mono text-[13px] ${tool === current ? "text-night-ink" : "text-night-muted"}`}>
                <span aria-hidden className={tool === current ? "text-e1" : "text-night-line"}>
                  {tool === current ? "●" : "○"}
                </span>
                {tool}
                {tool === beta && <span className="text-[11px] text-e1">beta</span>}
              </li>
            ))}
          </ul>
          <div className="streaks px-4 py-10 sm:px-12 sm:py-16">
            <div className="overflow-hidden rounded-[10px]">
              <div className="w-[max(100%,720px)]">
                <AppWindow />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- recovery */

const GET_BACK_ICONS: LucideIcon[] = [Trash2, History, ScanSearch];
const FIX_ICONS: LucideIcon[] = [FileWarning, HardDrive, MonitorCog];

function ToolColumn({ label, items, icons, first }: { label: string; items: [string, string][]; icons: LucideIcon[]; first?: boolean }) {
  return (
    <div className={first ? "" : "border-t border-night-line md:border-t-0 md:border-l"}>
      <p className="label border-b border-night-line px-5 py-4 sm:px-10">{label}</p>
      <ul>
        {items.map(([name, text], i) => {
          const Icon = icons[i];
          return (
          <li key={name} className={`flex items-start gap-4 px-5 py-6 sm:px-10 ${i ? "border-t border-night-line" : ""}`}>
            <Icon size={18} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-night-muted" />
            <div>
              <p className="text-[15px] font-medium">{name}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-night-muted">{text}</p>
            </div>
          </li>
          );
        })}
      </ul>
    </div>
  );
}

function Recovery({ t }: { t: Dict["recovery"] }) {
  return (
    <section aria-labelledby="recovery" className="border-t border-night-line">
      <div className="frame">
        <SectionHead
          n="003 · beta"
          id="recovery"
          night
          title={
            <>
              {t.title[0]}
              <span className="ember-text">{t.title[1]}</span>
              {t.title[2]}
            </>
          }
        >
          {t.lede}
        </SectionHead>
        <div className="grid md:grid-cols-2">
          <ToolColumn label={t.getBack} items={t.getBackItems} icons={GET_BACK_ICONS} first />
          <ToolColumn label={t.fix} items={t.fixItems} icons={FIX_ICONS} />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ safety */

function Safety({ t }: { t: Dict["safety"] }) {
  return (
    <section aria-labelledby="safety">
      <div className="frame">
        <SectionHead n="004" id="safety" title={t.title}>
          {t.lede}
        </SectionHead>
        <ol className="grid md:grid-cols-2">
          {t.rules.map(([title, text], i) => (
            <li key={title} className={`border-line px-5 py-10 sm:px-10 ${i ? "border-t" : ""} ${i === 1 ? "md:border-t-0" : ""} ${i % 2 ? "md:border-l" : ""}`}>
              <span className="label">[{String(i + 1).padStart(2, "0")}]</span>
              <h3 className="mt-4 text-[18px] font-medium tracking-[-0.015em]">{title}</h3>
              <p className="mt-2 max-w-[44ch] text-[15px] leading-relaxed text-muted text-pretty">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- closing */

function Closing({ t }: { t: Dict["closing"] }) {
  return (
    <section aria-labelledby="closing" className="border-t border-line">
      <div className="frame">
        <div className="streaks flex flex-col items-center px-5 py-24 text-center text-white sm:py-32">
          <LogoMark size={64} />
          <h2 id="closing" className="mt-8 max-w-[16ch] text-[clamp(2rem,4.6vw,3.5rem)] leading-[1.06] font-semibold tracking-[-0.04em] text-balance">
            {t.title}
          </h2>
          <p className="mt-4 max-w-[28rem] text-[16px] text-white/70">{t.lede}</p>
          <a href={site.download} className="btn btn-light mt-9 !h-11 !px-5">
            <Download size={16} aria-hidden />
            {t.cta}
            <ArrowRight size={15} aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}
