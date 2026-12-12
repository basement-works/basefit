"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Wordmark } from "./brand";
import { ThemeToggle } from "./theme-toggle";
import { LangSwitch } from "./lang-switch";
import { site } from "@/lib/site";
import { localePath, type Dict, type Locale } from "@/lib/i18n";

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

const SECTIONS = ["features", "app", "recovery"] as const;

/** Which link is "here": a page for /blog and /changelog, the section in view on the landing page. */
function useActive(path: string) {
  const [section, setSection] = useState<string | null>(null);
  const onHome = path === "/";
  useEffect(() => {
    if (!onHome) return;
    const els = SECTIONS.map((id) => document.getElementById(id)?.closest("section")).filter(Boolean) as HTMLElement[];
    const seen = new Map<Element, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target, e.isIntersecting);
        const hit = els.find((el) => seen.get(el));
        setSection(hit ? (hit.querySelector("h2")?.id ?? null) : null);
      },
      // A thin band a third of the way down: whichever section crosses it is "current".
      { rootMargin: "-30% 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [onHome]);
  if (path.startsWith("/blog")) return "blog";
  if (path.startsWith("/changelog")) return "changelog";
  return onHome ? section : null;
}

export function Nav({ lang, t }: { lang: Locale; t: Dict["nav"] }) {
  const pathname = usePathname() || "/";
  // The visible URL without the /id prefix, so both languages share one set of keys.
  const path = lang === "id" ? pathname.replace(/^\/id(?=\/|$)/, "") || "/" : pathname;
  const home = localePath(lang, "/");
  const base = home === "/" ? "" : home;
  const links = [
    ["features", t.features, `${base}/#features`],
    ["app", t.app, `${base}/#app`],
    ["recovery", t.recovery, `${base}/#recovery`],
    ["blog", t.blog, localePath(lang, "/blog")],
    ["changelog", t.changelog, localePath(lang, "/changelog")],
  ] as const;

  const active = useActive(path);
  const [scrolled, setScrolled] = useState(false);
  const [night, setNight] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let frame = 0;
    // Looked up once per page, not on every scroll frame.
    const probe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) / 2 || 30;
    const dark = [...document.querySelectorAll<HTMLElement>(".on-night")];
    const on = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setScrolled(window.scrollY > 4);
        // Match whatever is under the nav: dark ("on-night") sections turn it dark too.
        const under = dark.some((el) => {
          const r = el.getBoundingClientRect();
          return r.top <= probe && r.bottom >= probe;
        });
        setNight(under);
      });
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const wide = matchMedia("(min-width: 768px)");
    const onWide = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      root.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  // The pill that slides behind the active link.
  const listRef = useRef<HTMLUListElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    const measure = () => {
      const el = active ? list?.querySelector<HTMLElement>(`[data-key="${active}"]`) : null;
      setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    // Layout has to be measured after render, and again once the web font changes the widths.
    measure();
    document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure);
    if (list) ro.observe(list);
    return () => ro.disconnect();
  }, [active, lang]);


  return (
    <header
      className={`nav fixed inset-x-0 top-0 z-50 border-b border-line ${night && !open ? "nav-night" : ""} ${open ? "bg-paper" : scrolled ? "bg-paper/85 backdrop-blur-md" : "bg-paper"}`}
      style={{ height: "var(--nav-h)" }}
    >
      <nav aria-label="Main" className="frame flex h-full items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href={home} aria-label={t.home} className="rounded-md">
            <Wordmark />
          </Link>
          <ul ref={listRef} className="relative hidden items-center md:flex">
            <span
              aria-hidden
              className="absolute inset-y-1 left-0 rounded-md bg-paper-2 transition-[transform,width,opacity] duration-300 ease-[var(--ease-out)]"
              style={{ width: pill?.w ?? 0, transform: `translateX(${pill?.x ?? 0}px)`, opacity: pill ? 1 : 0 }}
            />
            {links.map(([key, label, href]) => (
              <li key={key} data-key={key} className="relative">
                <Link
                  href={href}
                  aria-current={active === key ? (key === "blog" || key === "changelog" ? "page" : "location") : undefined}
                  className={`block rounded-md px-3 py-2 text-[14px] transition-colors duration-150 ${active === key ? "text-ink" : "text-muted hover:text-ink"}`}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1">
          <LangSwitch lang={lang} path={path} className="mr-1 max-sm:hidden" />
          <ThemeToggle label={t.themeToggle} />
          <a href={site.github} aria-label={t.github} className="hidden size-9 place-items-center rounded-md text-muted transition-colors hover:text-ink sm:grid">
            <GitHubIcon />
          </a>
          <a href={site.download} className="btn btn-primary ml-1 !h-9 !px-3.5">
            {t.download}
          </a>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label="Menu"
            className="grid size-9 place-items-center rounded-md text-ink md:hidden"
          >
            {open ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
          </button>
        </div>
      </nav>

      {/* Mobile menu: fills the screen under the bar; the page behind stops scrolling. */}
      <div id="mobile-menu" hidden={!open} className="fixed inset-x-0 top-[var(--nav-h)] bottom-0 overflow-y-auto overscroll-contain bg-paper md:hidden">
        <div className="frame flex min-h-full flex-col px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <ul className="flex flex-col">
            {links.map(([key, label, href], i) => (
              <li key={key} className="menu-item border-b border-line" style={{ "--i": i } as CSSProperties}>
                <Link
                  href={href}
                  onClick={() => setOpen(false)}
                  aria-current={active === key ? "page" : undefined}
                  className={`flex items-center justify-between py-4 text-[26px] leading-none font-semibold tracking-[-0.035em] ${active === key ? "text-ink" : "text-ink-2"}`}
                >
                  {label}
                  {active === key ? <span className="size-2 rounded-full bg-e2" aria-hidden /> : <span className="label">{String(i + 1).padStart(2, "0")}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <div className="menu-item mt-auto flex flex-col gap-3 pt-10" style={{ "--i": links.length } as CSSProperties}>
            <LangSwitch lang={lang} path={path} size="lg" />
            <a href={site.download} className="btn btn-primary !h-12 w-full text-[15px]">
              {t.download}
            </a>
            <a href={site.github} className="btn btn-secondary !h-12 w-full text-[15px]">
              <GitHubIcon /> GitHub
            </a>
          </div>
        </div>
      </div>
    </header>
  );
}
