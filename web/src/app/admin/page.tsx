import { Suspense } from "react";
import Link from "next/link";
import { FileText, PenLine } from "lucide-react";
import { AdminBar } from "@/components/admin/admin-bar";
import { requireAdmin } from "@/lib/admin/auth";
import { storeMode } from "@/lib/admin/store";
import { listAllPosts } from "@/lib/blog/posts";
import { formatDateFor } from "@/lib/i18n";

export default function AdminHome() {
  return (
    <Suspense fallback={<div className="h-[var(--admin-bar-h)] border-b border-line" />}>
      <Dashboard />
    </Suspense>
  );
}

const MODE_NOTE = {
  disk: "Saves go to web/content/blog on this computer. Commit and push them to publish the site.",
  github: "Saves are committed to GitHub. Each one goes live after the next deploy, about a minute later.",
  "read-only": "This deployment can’t save. Run the admin locally with pnpm dev, or set GITHUB_TOKEN to publish through GitHub.",
};

async function Dashboard() {
  await requireAdmin();
  const posts = await listAllPosts();
  const mode = storeMode();

  return (
    <>
      <AdminBar />
      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label">blog</p>
            <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.03em]">Posts</h1>
          </div>
          <p className={`max-w-[34rem] rounded-lg border px-3 py-2 text-[13px] ${mode === "read-only" ? "border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[#92400e]" : "border-line bg-surface text-muted"}`}>
            {MODE_NOTE[mode]}
          </p>
        </div>

        {posts.length === 0 ? (
          <div className="mt-8 grid place-items-center rounded-xl border border-dashed border-line-strong bg-surface px-6 py-20 text-center">
            <FileText size={28} strokeWidth={1.5} className="text-faint" aria-hidden />
            <p className="mt-4 text-[16px] font-medium">No posts yet</p>
            <p className="mt-1 text-[14px] text-muted">Write the first one — it stays a draft until you publish.</p>
            <Link href="/admin/new" className="btn btn-primary mt-6">
              <PenLine size={15} aria-hidden /> Write a post
            </Link>
          </div>
        ) : (
          <ul className="mt-8 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {posts.map((p) => (
              <li key={p.slug}>
                <Link href={`/admin/edit/${p.slug}`} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-paper sm:px-5">
                  <div className="relative hidden aspect-[16/9] w-24 shrink-0 overflow-hidden rounded-md border border-line bg-paper-2 sm:block">
                    {p.banner && (
                      // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail; may be a file uploaded moments ago
                      <img src={p.banner} alt="" className="absolute inset-0 size-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{p.title}</p>
                    <p className="mt-0.5 truncate text-[13px] text-muted">
                      {p.author.name} · {formatDateFor("en", p.date)} · {p.readingMinutes} min read
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11.5px] ${p.draft ? "bg-paper-2 text-ink-2" : "bg-[#22c55e]/10 text-[#15803d]"}`}>
                    {p.draft ? "draft" : "published"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
