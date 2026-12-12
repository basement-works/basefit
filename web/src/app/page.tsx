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
import { Wordmark } from "@/components/brand";
import { site } from "@/lib/site";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export default function Home() {
  return (
    <>
      <Nav />
      <main id="main" tabIndex={-1} className="overflow-x-clip outline-none">
        <Hero />
        <Features />
        <Recovery />
        <Safety />
        <Closing />
      </main>
      <Footer />
    </>
  );
}

const Container = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`mx-auto max-w-[1120px] px-5 sm:px-8 ${className}`}>{children}</div>
);

function SectionHead({ id, label, title, children }: { id: string; label: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="max-w-[36rem]">
      <p className="eyebrow">{label}</p>
      <h2 id={id} className="mt-3 text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">
        {title}
      </h2>
      {children && <p className="mt-4 text-[16px] leading-relaxed text-muted text-pretty">{children}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------- hero */

function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="pt-[calc(var(--nav-h)+72px)] sm:pt-[calc(var(--nav-h)+112px)]">
      <Container className="text-center">
        <a
          href="#recovery"
          className="enter inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-[13px] text-muted transition-colors duration-150 hover:border-line-strong hover:text-ink"
          style={d(0)}
        >
          <span className="size-1.5 rounded-full bg-brand" aria-hidden />
          New: Recovery tools, in beta
          <ArrowRight size={13} aria-hidden />
        </a>

        <h1
          id="hero-title"
          className="enter mx-auto mt-6 max-w-[14ch] text-[clamp(2.5rem,6.4vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.04em] text-balance"
          style={d(60)}
        >
          Storage, kept healthy.
        </h1>

        <p className="enter mx-auto mt-6 max-w-[34rem] text-[17px] leading-relaxed text-muted text-pretty sm:text-[18px]" style={d(120)}>
          See what fills your drives and why, then clear it with confidence — on your PC, and on the phones, USB drives and SD cards you plug in.
        </p>

        <div className="enter mt-9 flex flex-wrap items-center justify-center gap-3" style={d(180)}>
          <a href={site.download} className="btn btn-primary !h-11 !px-5">
            <Download size={16} aria-hidden />
            Download for Windows
          </a>
          <a href={site.github} className="btn btn-secondary !h-11 !px-5">
            View on GitHub
          </a>
        </div>
        <p className="enter num mt-5 font-mono text-[12px] text-faint" style={d(220)}>
          Free · Windows 10 &amp; 11 · v{site.version}
        </p>
      </Container>

      <div className="enter mx-auto mt-16 max-w-[1180px] px-5 sm:mt-20 sm:px-8" style={d(300)}>
        {/* Wider than the viewport on phones: it reads as a crop of the app, not a postage stamp. */}
        <div className="overflow-hidden">
          <div className="w-[max(100%,720px)]">
            <AppWindow />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- features */

const FEATURES: [LucideIcon, string, string][] = [
  [Gauge, "Know why it’s full", "Windows, apps, caches, page files, developer tools, downloads and media — each measured, explained and linked to its fix."],
  [Sparkles, "Clear the clutter", "Temp files, crash dumps, update leftovers and browser caches. Never your history or passwords."],
  [Package, "Uninstall cleanly", "Desktop and Store apps with real sizes and icons. Leftovers are swept up afterwards."],
  [PieChart, "Find heavy folders", "Space Lens ranks any folder by size, so the biggest one stands out immediately."],
  [FolderGit2, "Reclaim build folders", "node_modules, target, .next and friends — only beside the manifest that can rebuild them."],
  [Smartphone, "Phones and drives, too", "Android over USB or Wi‑Fi, plus USB sticks and SD cards: per-app caches, thumbnails and old APKs."],
];

function Features() {
  return (
    <section aria-labelledby="features" className="py-28 sm:py-36">
      <Container>
        <SectionHead id="features" label="Features" title="Every gigabyte, accounted for.">
          Six focused tools with one rule: you see the reason before anything is removed.
        </SectionHead>

        <ul className="mt-14 grid overflow-hidden rounded-xl border border-line sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, title, body]) => (
            <li key={title} className="-mt-px -ml-px border-t border-l border-line p-7 sm:p-8">
              <span className="grid size-9 place-items-center rounded-lg border border-line text-ink-2">
                <Icon size={17} strokeWidth={1.75} aria-hidden />
              </span>
              <h3 className="mt-5 text-[15px] font-semibold tracking-[-0.01em]">{title}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted text-pretty">{body}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

/* ---------------------------------------------------------------- recovery */

const GET_BACK: [LucideIcon, string, string][] = [
  [Trash2, "Recycle Bin", "Put deleted files back exactly where they were."],
  [History, "Previous versions", "Pull lost files out of the snapshots Windows keeps."],
  [ScanSearch, "Deep undelete", "Recover files after an emptied bin or a quick format."],
];
const FIX: [LucideIcon, string, string][] = [
  [FileWarning, "Damaged files", "Find empty, cut-off and mislabelled photos and documents."],
  [HardDrive, "Drive repair", "Fix file system errors and undo the shortcut virus."],
  [MonitorCog, "Windows repair", "Replace damaged system files from Windows Update."],
];

function ToolList({ label, items }: { label: string; items: typeof GET_BACK }) {
  return (
    <div>
      <h3 className="text-[13px] font-medium text-muted">{label}</h3>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {items.map(([Icon, name, text]) => (
          <li key={name} className="flex items-start gap-4 py-5">
            <Icon size={18} strokeWidth={1.75} aria-hidden className="mt-0.5 shrink-0 text-ink-2" />
            <div>
              <p className="text-[15px] font-medium">{name}</p>
              <p className="mt-1 text-[14px] leading-relaxed text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Recovery() {
  return (
    <section aria-labelledby="recovery" className="border-y border-line bg-subtle py-28 sm:py-36">
      <Container>
        <div className="grid gap-14 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-20">
          <div>
            <SectionHead
              id="recovery"
              label="Recovery · Beta"
              title="When something goes missing."
            >
              Bring back deleted files, repair damaged ones and fix drives that misbehave. Every restore is written as a new file — your originals are never overwritten.
            </SectionHead>
          </div>
          <div className="grid gap-10 sm:grid-cols-2 sm:gap-8">
            <ToolList label="Get files back" items={GET_BACK} />
            <ToolList label="Fix what’s broken" items={FIX} />
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ safety */

const RULES: [string, string][] = [
  ["Review first, always.", "Scans only read. Nothing is removed until you confirm a list you can inspect item by item — and what you confirm is deleted permanently, so you see exactly what it is."],
  ["Your files stay out of it.", "Documents, photos and personal folders are never part of a scan. Old installers and phone backups are listed separately and off by default."],
  ["Files in use are left alone.", "Anything Windows has open is skipped and reported, never forced. Deep clean asks apps to close first."],
  ["System folders are off limits.", "Windows, Program Files and your user folders are refused outright, whatever you click."],
];

function Safety() {
  return (
    <section aria-labelledby="safety" className="py-28 sm:py-36">
      <Container>
        <div className="grid gap-14 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-20">
          <div className="lg:sticky lg:top-[calc(var(--nav-h)+48px)] lg:self-start">
            <SectionHead id="safety" label="Safety" title="Careful by default.">
              A cleaner is only useful if you can trust it. Basefit follows four rules it never bends.
            </SectionHead>
          </div>
          <ol className="border-t border-line">
            {RULES.map(([title, text], i) => (
              <li key={title} className="grid grid-cols-[2.5rem_1fr] gap-x-4 border-b border-line py-7 sm:grid-cols-[3.5rem_1fr]">
                <span className="num pt-0.5 font-mono text-[13px] text-faint" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-[17px] font-semibold tracking-[-0.015em]">{title}</h3>
                  <p className="mt-2 max-w-[52ch] text-[15px] leading-relaxed text-muted text-pretty">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Container>
    </section>
  );
}

/* ----------------------------------------------------------------- closing */

function Closing() {
  return (
    <section aria-labelledby="closing" className="pb-28 sm:pb-36">
      <Container>
        <div className="flex flex-col items-start justify-between gap-8 rounded-xl border border-line p-8 sm:p-12 md:flex-row md:items-center">
          <div>
            <h2 id="closing" className="text-[clamp(1.5rem,2.8vw,2rem)] leading-[1.15] font-semibold tracking-[-0.025em]">
              Make room. Keep it that way.
            </h2>
            <p className="mt-2 text-[15px] text-muted">Free for Windows 10 and 11. Updates itself and keeps your settings.</p>
          </div>
          <a href={site.download} className="btn btn-primary !h-11 shrink-0 !px-5">
            <Download size={16} aria-hidden />
            Download Basefit
          </a>
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ footer */

function Footer() {
  return (
    <footer className="border-t border-line">
      <Container className="flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Wordmark size={20} />
          <span className="text-[13px] text-faint">© 2026 Basement Works</span>
        </div>
        <ul className="flex gap-6 text-[14px] text-muted">
          <li>
            <a href={site.releases} className="transition-colors hover:text-ink">
              Releases
            </a>
          </li>
          <li>
            <a href={site.github} className="transition-colors hover:text-ink">
              GitHub
            </a>
          </li>
          <li>
            <a href="#top" className="transition-colors hover:text-ink">
              Back to top
            </a>
          </li>
        </ul>
      </Container>
    </footer>
  );
}
