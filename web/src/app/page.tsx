import type { CSSProperties, ReactNode } from "react";
import { ArrowDown, ArrowRight, Download, FileWarning, HardDrive, History, MonitorCog, ScanSearch, Trash2, type LucideIcon } from "lucide-react";
import { Nav } from "@/components/nav";
import { AppWindow } from "@/components/app-window";
import { MeetBit } from "@/components/meet-bit";
import { Wordmark } from "@/components/brand";
import { AppsMini, CleanMini, DevicesMini, LensMini, ProjectsMini, StorageMini } from "@/components/minis";
import { site } from "@/lib/site";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export default function Home() {
  return (
    <>
      <Nav />
      <main id="main" tabIndex={-1} className="overflow-x-clip outline-none">
        <Hero />
        <Statement />
        <Features />
        <Recovery />
        <Safety />
        <Bit />
        <Closing />
      </main>
      <Footer />
    </>
  );
}

/* -------------------------------------------------------------------- hero */

function Hero() {
  return (
    <section id="top" aria-labelledby="hero-title" className="relative pt-[calc(var(--nav-h)+64px)] sm:pt-[calc(var(--nav-h)+104px)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[720px]"
        style={{ background: "radial-gradient(60% 52% at 50% 0%, color-mix(in srgb, var(--accent) 13%, transparent), transparent 72%)" }}
      />
      <div className="relative mx-auto max-w-[1200px] px-5 text-center sm:px-8">
        <a
          href="#recovery"
          className="intro link-arrow inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 py-1.5 pr-3 pl-1.5 text-[13px] text-ink-2 transition-colors duration-200 hover:border-line-strong"
          style={d(0)}
        >
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent">New</span>
          Recovery tools, in beta
          <ArrowRight size={13} aria-hidden className="text-faint" />
        </a>

        <h1 id="hero-title" className="mt-8 text-[clamp(3.1rem,10.5vw,8rem)] leading-[0.94] font-semibold tracking-[-0.05em] text-balance">
          <span className="line-mask">
            <span style={d(90)}>Storage,</span>
          </span>
          <span className="line-mask">
            <span style={d(190)} className="text-muted">
              kept healthy.
            </span>
          </span>
        </h1>

        <p className="intro mx-auto mt-8 max-w-[38rem] text-[17px] leading-relaxed text-muted text-pretty sm:text-[19px]" style={d(380)}>
          See what fills your drives and why, then clear it with confidence — on your PC, and on the phones, USB drives and SD cards you plug in.
        </p>

        <div className="intro mt-10 flex flex-wrap items-center justify-center gap-3" style={d(480)}>
          <a href={site.download} className="btn btn-primary">
            <Download size={17} strokeWidth={2.2} aria-hidden />
            Download for Windows
          </a>
          <a href="#features" className="btn btn-quiet link-arrow">
            See what it does
            <ArrowDown size={15} aria-hidden />
          </a>
        </div>
        <p className="intro num mt-5 text-[13px] text-faint" style={d(560)}>
          Free · Windows 10 and 11 · Version {site.version}
        </p>
      </div>

      <div className="intro relative mx-auto mt-16 max-w-[1260px] px-5 sm:mt-24 sm:px-8" style={d(680)}>
        <div className="tilt-stage">
          {/* Wider than the viewport on phones: it reads as a crop of the app, not a postage stamp. */}
          <div className="tilt w-[max(100%,720px)] origin-top">
            <AppWindow />
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- statement */

const STATEMENT = "Most cleaners guess. Basefit measures every drive, tells you what each gigabyte is for, and removes only what you approve.";

function Statement() {
  const words = STATEMENT.split(" ");
  const step = `${(54 / words.length).toFixed(2)}%`;
  return (
    <section aria-label="Why Basefit" className="mx-auto max-w-[1200px] px-5 py-32 sm:px-8 sm:py-48">
      <p className="mx-auto max-w-[22ch] text-center text-[clamp(1.9rem,5.2vw,3.9rem)] leading-[1.12] font-semibold tracking-[-0.035em] text-balance">
        {words.map((w, i) => (
          <span key={i} className="word" style={{ "--i": i, "--step": step } as CSSProperties}>
            {w}
            {i < words.length - 1 ? " " : ""}
          </span>
        ))}
      </p>
    </section>
  );
}

/* ---------------------------------------------------------------- features */

function SectionHead({ id, title, children, align = "left" }: { id: string; title: ReactNode; children: ReactNode; align?: "left" | "center" }) {
  return (
    <div data-reveal className={align === "center" ? "mx-auto max-w-[40rem] text-center" : "max-w-[40rem]"}>
      <h2 id={id} className="text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-semibold tracking-[-0.04em] text-balance">
        {title}
      </h2>
      <p className="mt-5 text-[17px] leading-relaxed text-muted text-pretty sm:text-lg">{children}</p>
    </div>
  );
}

function Card({ title, body, children, className = "", delay = 0 }: { title: string; body: string; children: ReactNode; className?: string; delay?: number }) {
  return (
    <article data-reveal style={d(delay)} className={`flex flex-col rounded-[28px] border border-line bg-surface p-7 sm:p-8 ${className}`}>
      <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{title}</h3>
      <p className="mt-2 max-w-[36ch] text-[15px] leading-relaxed text-muted text-pretty">{body}</p>
      <div className="mt-auto pt-9">{children}</div>
    </article>
  );
}

function Features() {
  return (
    <section aria-labelledby="features" className="mx-auto max-w-[1200px] px-5 pb-32 sm:px-8 sm:pb-44">
      <SectionHead id="features" title="Every gigabyte, accounted for.">
        Six focused tools, one rule: you see the reason before anything is removed.
      </SectionHead>

      <div className="mt-14 grid gap-4 sm:mt-20 lg:grid-cols-6">
        <Card
          className="lg:col-span-4"
          title="Know why it’s full"
          body="Windows, apps, caches, page files, developer tools, downloads and media — each measured, explained, and linked to the fix that applies."
        >
          <StorageMini />
        </Card>
        <Card className="lg:col-span-2" delay={80} title="Clear the clutter" body="Temp files, crash dumps and caches — never your history or passwords.">
          <CleanMini />
        </Card>
        <Card className="lg:col-span-2" title="Uninstall cleanly" body="Real sizes and real icons. Leftovers are swept up after.">
          <AppsMini />
        </Card>
        <Card className="lg:col-span-2" delay={60} title="Find the heavy folders" body="Space Lens ranks any folder by size, so the biggest stands out.">
          <LensMini />
        </Card>
        <Card className="lg:col-span-2" delay={120} title="Reclaim build folders" body="node_modules, target, .next and friends — only beside the manifest that rebuilds them.">
          <ProjectsMini />
        </Card>
        <article data-reveal className="grid items-center gap-10 rounded-[28px] border border-line bg-surface p-7 sm:p-10 lg:col-span-6 lg:grid-cols-[1fr_auto] lg:gap-16">
          <div>
            <h3 className="text-[19px] font-semibold tracking-[-0.02em]">Your phone and drives, too</h3>
            <p className="mt-2 max-w-[48ch] text-[15px] leading-relaxed text-muted text-pretty">
              Android over USB or Wi‑Fi — chip, battery and storage at a glance, per-app caches, gallery thumbnails and old APKs. USB sticks and SD cards get the same care.
            </p>
          </div>
          <div className="lg:pr-6">
            <DevicesMini />
          </div>
        </article>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- recovery */

const GET_BACK: [LucideIcon, string, string, string][] = [
  [Trash2, "Recycle Bin", "Put deleted files back exactly where they were.", "var(--r6)"],
  [History, "Previous versions", "Pull lost files out of the snapshots Windows keeps.", "var(--r8)"],
  [ScanSearch, "Deep undelete", "Recover files after an emptied bin or a quick format.", "var(--r5)"],
];
const FIX: [LucideIcon, string, string, string][] = [
  [FileWarning, "Damaged files", "Find empty, cut-off and mislabelled photos and documents.", "var(--r1)"],
  [HardDrive, "Drive repair", "Fix file system errors and undo the shortcut virus.", "var(--r2)"],
  [MonitorCog, "Windows repair", "Replace damaged system files from Windows Update.", "var(--r7)"],
];

function ToolList({ label, items, delay }: { label: string; items: typeof GET_BACK; delay: number }) {
  return (
    <div data-reveal style={d(delay)}>
      <h3 className="text-[13px] font-semibold tracking-[0.02em] text-[#a3a198]">{label}</h3>
      <ul className="mt-5 divide-y divide-white/[0.08] border-y border-white/[0.08]">
        {items.map(([Icon, name, text, color]) => (
          <li key={name} className="flex items-start gap-4 py-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}>
              <Icon size={18} strokeWidth={1.8} aria-hidden />
            </span>
            <div>
              <p className="text-[16px] font-semibold tracking-[-0.01em] text-[#f5f4ef]">{name}</p>
              <p className="mt-1 text-[14.5px] leading-relaxed text-[#a3a198]">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Recovery() {
  return (
    <section
      aria-labelledby="recovery"
      className="relative mx-2 overflow-hidden rounded-[32px] sm:mx-4 sm:rounded-[44px]"
      style={
        {
          background: "#161615",
          color: "#f5f4ef",
          "--r1": "#ff8b3e",
          "--r2": "#ffc53d",
          "--r5": "#0bd8b6",
          "--r6": "#52a9ff",
          "--r7": "#849dff",
          "--r8": "#bf7af0",
        } as CSSProperties
      }
    >
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(50% 60% at 85% 0%, rgb(217 119 87 / 0.16), transparent 70%)" }} />
      <div className="relative mx-auto max-w-[1200px] px-5 py-28 sm:px-8 sm:py-40">
        <div data-reveal className="max-w-[40rem]">
          <span className="inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-semibold tracking-[0.08em] text-[#e2a356] ring-1 ring-[#e2a356]/40">BETA</span>
          <h2 id="recovery" className="mt-6 text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-semibold tracking-[-0.04em] text-balance">
            When something goes missing.
          </h2>
          <p className="mt-5 text-[17px] leading-relaxed text-[#a3a198] text-pretty sm:text-lg">
            Bring back deleted files, repair damaged ones, and fix drives that misbehave. Every restore is written as a new file — your originals are never overwritten.
          </p>
        </div>
        <div className="mt-16 grid gap-12 sm:mt-20 md:grid-cols-2 md:gap-16">
          <ToolList label="Get files back" items={GET_BACK} delay={0} />
          <ToolList label="Fix what’s broken" items={FIX} delay={100} />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ safety */

const RULES: [string, string][] = [
  ["Review first, always.", "Scans only read. Nothing is removed until you confirm a list you can inspect item by item — and what you confirm is deleted permanently, so you see exactly what it is."],
  ["Your files stay out of it.", "Documents, photos and personal folders are never part of a scan. Old installers and phone backups are listed separately and off by default."],
  ["Files in use are left alone.", "Anything Windows has open is skipped and reported, never forced. Deep clean asks apps to close first."],
  ["Guard rails on uninstall.", "Force remove refuses to touch system folders, Program Files roots or your user folders."],
];

function Safety() {
  return (
    <section aria-labelledby="safety" className="mx-auto max-w-[1200px] px-5 py-32 sm:px-8 sm:py-44">
      <div className="grid gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
        <div className="lg:sticky lg:top-[calc(var(--nav-h)+48px)] lg:self-start">
          <SectionHead id="safety" title="Careful by default.">
            A cleaner is only useful if you trust it. Basefit is built around four rules it never bends.
          </SectionHead>
        </div>
        <ol className="border-t border-line">
          {RULES.map(([title, text], i) => (
            <li key={title} data-reveal style={d(i * 60)} className="grid grid-cols-[3rem_1fr] gap-x-4 border-b border-line py-8 sm:grid-cols-[4.5rem_1fr] sm:py-10">
              <span className="num pt-1 text-[14px] font-medium text-faint" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="text-[clamp(1.25rem,2.4vw,1.6rem)] font-semibold tracking-[-0.025em]">{title}</h3>
                <p className="mt-3 max-w-[52ch] text-[15.5px] leading-relaxed text-muted text-pretty">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------- Bit */

function Bit() {
  return (
    <section aria-labelledby="bit" className="mx-auto max-w-[1200px] px-5 pb-32 sm:px-8 sm:pb-44">
      <div className="rule mb-28 sm:mb-40" aria-hidden />
      <div className="grid items-center gap-14 md:grid-cols-2 md:gap-10">
        <div data-reveal className="max-w-[30rem]">
          <h2 id="bit" className="text-[clamp(2.2rem,5vw,3.75rem)] leading-[1.02] font-semibold tracking-[-0.04em]">
            Meet Bit.
          </h2>
          <p className="mt-5 text-[17px] leading-relaxed text-muted text-pretty sm:text-lg">
            A small drive with a face. Bit smiles when there’s room, goes quiet as a drive fills, and sweats when it’s nearly full — the quickest health check there is.
          </p>
        </div>
        <div data-reveal style={d(100)}>
          <MeetBit />
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- closing */

function Closing() {
  return (
    <section aria-labelledby="closing" className="relative mx-auto max-w-[1200px] px-5 pb-28 sm:px-8 sm:pb-36">
      <div data-reveal className="relative overflow-hidden rounded-[32px] border border-line bg-surface px-6 py-20 text-center sm:rounded-[44px] sm:py-28">
        <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(60% 70% at 50% 100%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 70%)" }} />
        <h2 id="closing" className="relative mx-auto max-w-[16ch] text-[clamp(2.4rem,6vw,4.5rem)] leading-[1] font-semibold tracking-[-0.045em] text-balance">
          Make room. Keep it that way.
        </h2>
        <p className="relative mx-auto mt-6 max-w-[30rem] text-[17px] leading-relaxed text-muted text-pretty">
          Free for Windows 10 and 11. Basefit updates itself and keeps your settings.
        </p>
        <div className="relative mt-10 flex justify-center">
          <a href={site.download} className="btn btn-primary !h-12 !px-6 !text-base">
            <Download size={18} strokeWidth={2.2} aria-hidden />
            Download Basefit
          </a>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ footer */

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-4">
          <Wordmark size={22} />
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
      </div>
    </footer>
  );
}
