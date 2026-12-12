import Image from "next/image";
import Link from "next/link";
import type { Author, PostMeta } from "@/lib/blog/types";
import { formatDateFor, localePath, type Locale } from "@/lib/i18n";
import { LogoMark } from "@/components/brand";

/** Author photo, or their initials on the ember gradient when there's no photo. */
export function Avatar({ author, size = 36 }: { author: Author; size?: number }) {
  if (author.avatar) {
    return <Image src={author.avatar} alt="" width={size} height={size} className="shrink-0 rounded-full border border-line object-cover" style={{ width: size, height: size }} />;
  }
  const initials = author.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-medium text-white"
      style={{ width: size, height: size, fontSize: size * 0.38, background: "var(--ember)" }}
    >
      {initials || "B"}
    </span>
  );
}

export function Byline({ post, lang, minRead, size = 36 }: { post: PostMeta; lang: Locale; minRead: string; size?: number }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar author={post.author} size={size} />
      <div className="min-w-0 text-[13.5px] leading-tight">
        <p className="truncate font-medium text-ink">
          {post.author.name}
          {post.author.role && <span className="font-normal text-muted"> · {post.author.role}</span>}
        </p>
        <p className="num mt-1 font-mono text-[12px] text-muted">
          <time dateTime={post.date}>{formatDateFor(lang, post.date)}</time> · {post.readingMinutes} {minRead}
        </p>
      </div>
    </div>
  );
}

/** The post banner, or the light-streak panel with the mark when none was uploaded. */
export function Banner({ post, sizes, priority, className = "" }: { post: PostMeta; sizes: string; priority?: boolean; className?: string }) {
  return (
    <div className={`relative aspect-[16/9] overflow-hidden ${className}`}>
      {post.banner ? (
        <Image src={post.banner} alt={post.bannerAlt ?? ""} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <div className="streaks absolute inset-0 grid place-items-center">
          <LogoMark size={56} />
        </div>
      )}
    </div>
  );
}

export function Tags({ tags, night }: { tags: string[]; night?: boolean }) {
  if (!tags.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <li key={t} className={`rounded-md border px-2 py-0.5 font-mono text-[11.5px] ${night ? "border-night-line text-night-muted" : "border-line bg-surface text-muted"}`}>
          {t}
        </li>
      ))}
    </ul>
  );
}

export function PostCard({ post, lang, minRead }: { post: PostMeta; lang: Locale; minRead: string }) {
  return (
    <article className="group relative flex h-full flex-col">
      <Banner post={post} sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw" className="rounded-lg border border-line" />
      <div className="flex flex-1 flex-col pt-5">
        <p className="label">
          <time dateTime={post.date}>{formatDateFor(lang, post.date)}</time>
          {post.tags[0] && <> · {post.tags[0]}</>}
        </p>
        <h3 className="mt-2 text-[19px] leading-snug font-medium tracking-[-0.02em] text-balance">
          <Link href={localePath(lang, `/blog/${post.slug}`)} className="after:absolute after:inset-0 group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">
            {post.title}
          </Link>
        </h3>
        {post.excerpt && <p className="mt-2 line-clamp-3 text-[14.5px] leading-relaxed text-muted">{post.excerpt}</p>}
        <div className="mt-auto pt-5">
          <Byline post={post} lang={lang} minRead={minRead} size={28} />
        </div>
      </div>
    </article>
  );
}
