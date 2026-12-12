"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, Loader2, Trash2 } from "lucide-react";
import { deletePost, savePost } from "@/app/admin/actions";
import { slugify, type Post } from "@/lib/blog/types";
import { ImageField } from "./image-field";
import { RichEditor } from "./rich-editor";

const AUTHOR_KEY = "basefit-admin-author";

type Draft = Omit<Post, "readingMinutes">;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-2.5 font-mono text-[11.5px] tracking-wide text-muted uppercase">{title}</h2>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-faint">{hint}</span>}
    </label>
  );
}

const input = "h-9 w-full rounded-lg border border-line bg-surface px-3 text-[14px] outline-none transition-colors placeholder:text-faint focus:border-ink";

export function PostEditor({ post, today }: { post?: Post; today: string }) {
  const router = useRouter();
  const isNew = !post;
  const [d, setD] = useState<Draft>(
    () =>
      post ?? {
        slug: "",
        title: "",
        excerpt: "",
        date: today,
        author: { name: "" },
        tags: [],
        draft: true,
        body: "",
      },
  );
  const [savedSlug, setSavedSlug] = useState(post?.slug);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [tagsText, setTagsText] = useState((post?.tags ?? []).join(", "));
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const title = useRef<HTMLTextAreaElement>(null);

  // New posts start with the last author used on this browser.
  useEffect(() => {
    if (!isNew) return;
    try {
      const saved = JSON.parse(localStorage.getItem(AUTHOR_KEY) ?? "null");
      // One-time read of browser storage after mount (not available during SSR).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved?.name) setD((x) => ({ ...x, author: saved }));
    } catch {}
    title.current?.focus();
  }, [isNew]);

  const update = useCallback((patch: Partial<Draft>) => {
    setD((x) => ({ ...x, ...patch }));
    setDirty(true);
    setStatus(null);
  }, []);

  // Grow the title box with its text.
  useEffect(() => {
    const t = title.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }, [d.title]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = useCallback(
    (draft: boolean) => {
      start(async () => {
        const tags = tagsText.split(",").map((t) => t.trim()).filter(Boolean);
        const r = await savePost({ ...d, tags, draft, previousSlug: savedSlug });
        if (!r.ok) return setStatus({ kind: "error", text: r.error });
        localStorage.setItem(AUTHOR_KEY, JSON.stringify(d.author));
        setD((x) => ({ ...x, draft, tags }));
        setDirty(false);
        const where = r.mode === "github" ? "Committed to GitHub — live after the next deploy (about a minute)." : draft ? "Draft saved." : "Published.";
        setStatus({ kind: "ok", text: where });
        if (savedSlug !== r.slug) {
          setSavedSlug(r.slug);
          router.replace(`/admin/edit/${r.slug}`, { scroll: false });
        }
      });
    },
    [d, tagsText, savedSlug, router],
  );

  // Ctrl/Cmd+S saves, keeping the current status.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!pending) save(d.draft);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, d.draft, pending]);

  const onError = useCallback((text: string) => setStatus({ kind: "error", text }), []);
  const published = !!savedSlug && !d.draft;

  return (
    <div className="mx-auto grid max-w-[1200px] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      {/* ----------------------------------------------------------- writing */}
      <div className="min-w-0 space-y-4">
        <div className="rounded-xl border border-line bg-surface px-6 pt-7 pb-5 sm:px-10">
          <textarea
            ref={title}
            rows={1}
            value={d.title}
            placeholder="Post title"
            aria-label="Title"
            onChange={(e) => {
              const t = e.target.value.replace(/\n/g, " ");
              update(slugTouched ? { title: t } : { title: t, slug: slugify(t) });
            }}
            className="w-full resize-none overflow-hidden bg-transparent text-[clamp(1.75rem,3.4vw,2.5rem)] leading-[1.1] font-medium tracking-[-0.03em] outline-none placeholder:text-faint"
          />
          <textarea
            rows={2}
            value={d.excerpt}
            placeholder="A one or two sentence summary, shown on the blog and in link previews."
            aria-label="Excerpt"
            maxLength={280}
            onChange={(e) => update({ excerpt: e.target.value })}
            className="mt-3 w-full resize-none bg-transparent text-[16px] leading-relaxed text-muted outline-none placeholder:text-faint"
          />
        </div>
        <RichEditor initial={d.body} onChange={(body) => update({ body })} onError={onError} />
      </div>

      {/* ----------------------------------------------------------- sidebar */}
      <aside className="space-y-4 lg:sticky lg:top-[calc(var(--admin-bar-h)+24px)] lg:self-start">
        <Card title="Publish">
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-muted">Status</span>
            <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[12px] ${published ? "bg-[#22c55e]/10 text-[#15803d]" : "bg-paper-2 text-ink-2"}`}>
              <span className={`size-1.5 rounded-full ${published ? "bg-[#22c55e]" : "bg-faint"}`} aria-hidden />
              {published ? "published" : savedSlug ? "draft" : "not saved"}
            </span>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => save(true)} className="btn btn-secondary flex-1 !h-9">
              {published ? "Unpublish" : "Save draft"}
            </button>
            <button type="button" disabled={pending} onClick={() => save(false)} className="btn btn-primary flex-1 !h-9">
              {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : null}
              {published ? "Update" : "Publish"}
            </button>
          </div>
          <p role="status" aria-live="polite" className={`min-h-[18px] text-[12.5px] ${status?.kind === "error" ? "text-[#dc2626]" : "text-muted"}`}>
            {status ? (
              <span className="inline-flex items-start gap-1.5">
                {status.kind === "ok" && <Check size={14} className="mt-0.5 shrink-0 text-[#16a34a]" aria-hidden />}
                {status.text}
              </span>
            ) : dirty ? (
              "Unsaved changes · Ctrl+S to save"
            ) : (
              ""
            )}
          </p>
          {published && (
            <a href={`/blog/${savedSlug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-ink hover:underline">
              View post <ArrowUpRight size={14} aria-hidden />
            </a>
          )}
        </Card>

        <Card title="Banner">
          <ImageField value={d.banner} name={`${d.slug || "post"}-banner`} label="Banner" onChange={(banner) => update({ banner })} onError={onError} />
          {d.banner && (
            <Field label="Alt text" hint="Describe the image for screen readers.">
              <input className={input} value={d.bannerAlt ?? ""} onChange={(e) => update({ bannerAlt: e.target.value })} />
            </Field>
          )}
        </Card>

        <Card title="Author">
          <ImageField
            shape="avatar"
            value={d.author.avatar}
            name={`${d.author.name || "author"}-avatar`}
            label="Author photo"
            onChange={(avatar) => update({ author: { ...d.author, avatar } })}
            onError={onError}
          />
          <Field label="Name">
            <input className={input} value={d.author.name} placeholder="Jane Doe" onChange={(e) => update({ author: { ...d.author, name: e.target.value } })} />
          </Field>
          <Field label="Role" hint="Optional, e.g. Engineer, Basement Works">
            <input className={input} value={d.author.role ?? ""} onChange={(e) => update({ author: { ...d.author, role: e.target.value } })} />
          </Field>
        </Card>

        <Card title="Details">
          <Field label="URL" hint={`/blog/${d.slug || "…"}`}>
            <input
              className={`${input} font-mono !text-[13px]`}
              value={d.slug}
              placeholder="my-post"
              onChange={(e) => {
                setSlugTouched(true);
                update({ slug: slugify(e.target.value.replace(/\s/g, "-")) || e.target.value.toLowerCase() });
              }}
            />
          </Field>
          <Field label="Publish date">
            <input type="date" className={input} value={d.date} onChange={(e) => update({ date: e.target.value })} />
          </Field>
          <Field label="Tags" hint="Comma separated, e.g. release, guide">
            <input className={input} value={tagsText} onChange={(e) => (setTagsText(e.target.value), setDirty(true))} />
          </Field>
        </Card>

        {savedSlug && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`Delete “${d.title || savedSlug}”? This removes the post file and can’t be undone here.`)) return;
              start(async () => {
                setDirty(false);
                const r = await deletePost(savedSlug);
                if (r && !r.ok) setStatus({ kind: "error", text: r.error });
              });
            }}
            className="inline-flex items-center gap-1.5 px-1 text-[13px] text-muted transition-colors hover:text-[#dc2626]"
          >
            <Trash2 size={14} aria-hidden /> Delete post
          </button>
        )}
      </aside>
    </div>
  );
}
