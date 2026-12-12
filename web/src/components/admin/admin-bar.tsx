import Link from "next/link";
import { ArrowUpRight, LogOut, Plus } from "lucide-react";
import { logout } from "@/app/admin/actions";
import { LogoMark } from "@/components/brand";

export function AdminBar({ crumb }: { crumb?: string }) {
  return (
    <header className="sticky top-0 z-20 h-[var(--admin-bar-h)] border-b border-line bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3 text-[14px]">
          <Link href="/admin" className="flex items-center gap-2 font-semibold tracking-[-0.02em]">
            <LogoMark size={22} />
            Basefit <span className="font-mono text-[12px] font-normal text-muted">/ admin</span>
          </Link>
          {crumb && <span className="truncate font-mono text-[12px] text-faint">/ {crumb}</span>}
        </div>
        <div className="flex items-center gap-1">
          <Link href="/blog" target="_blank" className="hidden items-center gap-1 rounded-md px-2.5 py-1.5 text-[13px] text-muted hover:text-ink sm:inline-flex">
            View blog <ArrowUpRight size={13} aria-hidden />
          </Link>
          <Link href="/admin/new" className="btn btn-primary !h-8 !px-3 !text-[13px]">
            <Plus size={14} aria-hidden /> New post
          </Link>
          <form action={logout}>
            <button type="submit" title="Sign out" aria-label="Sign out" className="grid size-8 place-items-center rounded-md text-muted hover:bg-paper-2 hover:text-ink">
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
