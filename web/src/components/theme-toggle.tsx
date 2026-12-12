"use client";

import { Moon, Sun } from "lucide-react";

/* The theme is applied before paint by THEME_SCRIPT (lib/theme), so CSS shows the right icon. */
export function ThemeToggle({ label }: { label: string }) {
  const toggle = () => {
    const root = document.documentElement;
    const dark = !root.classList.contains("dark");
    root.classList.toggle("dark", dark);
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-md text-muted transition-colors hover:text-ink"
    >
      <Sun size={17} className="hidden dark:block" aria-hidden />
      <Moon size={17} className="dark:hidden" aria-hidden />
    </button>
  );
}
