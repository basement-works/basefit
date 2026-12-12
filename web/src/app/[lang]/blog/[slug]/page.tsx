import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { Banner, Byline, PostCard, Tags } from "@/components/blog/parts";
import { getPost, listPosts } from "@/lib/blog/posts";
import { renderMarkdown } from "@/lib/blog/render";
import { getDict, hasLocale, localePath, type Locale } from "@/lib/i18n";

export async function generateStaticParams() {
  const posts = await listPosts();
  // Cache Components needs at least one entry; this one is never a valid slug, so it 404s.
  return posts.length ? posts.map((p) => ({ slug: p.slug })) : [{ slug: "_" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/blog/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  const post = await getPost(slug);
  if (!post) return { title: hasLocale(lang) ? getDict(lang).blog.notFound : "Post not found" };
  return {
    title: post.title,
    description: post.excerpt || undefined,
    authors: [{ name: post.author.name }],
    alternates: { languages: { en: `/blog/${slug}`, id: `/id/blog/${slug}` } },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt || undefined,
      publishedTime: post.date,
      authors: [post.author.name],
      tags: post.tags,
      images: post.banner ? [{ url: post.banner, alt: post.bannerAlt ?? "" }] : undefined,
    },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt || undefined, images: post.banner ? [post.banner] : undefined },
  };
}

export default async function PostPage({ params }: PageProps<"/[lang]/blog/[slug]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = getDict(lang);
  return (
    <>
      <Nav lang={lang} t={t.nav} />
      <main id="main" tabIndex={-1} className="pt-[var(--nav-h)] outline-none">
        <Suspense fallback={<div className="frame min-h-[70vh]" />}>
          {params.then(({ slug }) => (
            <Article slug={slug} lang={lang} />
          ))}
        </Suspense>
      </main>
      <Footer lang={lang} t={t.footer} />
    </>
  );
}

async function Article({ slug, lang }: { slug: string; lang: Locale }) {
  const b = getDict(lang).blog;
  const post = await getPost(slug);
  if (!post) notFound();
  const [html, more] = await Promise.all([renderMarkdown(post.body), listPosts()]);
  const others = more.filter((p) => p.slug !== post.slug).slice(0, 3);

  return (
    <article>
      <div className="frame">
        <header className="border-b border-line px-5 pt-12 pb-10 sm:px-10 sm:pt-16">
          <Link href={localePath(lang, "/blog")} className="label inline-flex items-center gap-1.5 transition-colors hover:text-ink">
            <ArrowLeft size={13} aria-hidden /> {b.backToAll}
          </Link>
          <div className="mx-auto mt-10 max-w-[44rem] text-center">
            <div className="flex justify-center">
              <Tags tags={post.tags} />
            </div>
            <h1 className="mt-6 text-[clamp(2.1rem,5vw,3.6rem)] leading-[1.04] font-semibold tracking-[-0.04em] text-balance">{post.title}</h1>
            {post.excerpt && <p className="mx-auto mt-5 max-w-[36rem] text-[18px] leading-relaxed text-muted text-pretty">{post.excerpt}</p>}
            <div className="mt-8 flex justify-center">
              <Byline post={post} lang={lang} minRead={b.minRead} size={40} />
            </div>
          </div>
        </header>

        <div className="border-b border-line p-3 sm:p-6">
          <Banner post={post} priority sizes="(min-width: 1200px) 1150px, 100vw" className="rounded-xl border border-line" />
        </div>

        <div className="px-5 py-14 sm:px-10 sm:py-20">
          {b.englishOnly && <p className="label mx-auto mb-8 max-w-[42rem]">{b.englishOnly}</p>}
          <div className="prose-post mx-auto max-w-[42rem]" dangerouslySetInnerHTML={{ __html: html }} />
        </div>

        <footer className="border-t border-line px-5 py-10 sm:px-10">
          <div className="mx-auto flex max-w-[42rem] flex-wrap items-center justify-between gap-4">
            <Byline post={post} lang={lang} minRead={b.minRead} size={44} />
            <Link href={localePath(lang, "/blog")} className="btn btn-secondary">
              <ArrowLeft size={15} aria-hidden /> {b.allPosts}
            </Link>
          </div>
        </footer>
      </div>

      {others.length > 0 && (
        <section aria-labelledby="more" className="border-t border-line">
          <div className="frame">
            <p id="more" className="label border-b border-line px-5 py-4 sm:px-10">
              {b.more}
            </p>
            <ul className="grid md:grid-cols-3">
              {others.map((p, i) => (
                <li key={p.slug} className={`px-5 py-10 sm:px-10 ${i ? "border-t border-line md:border-t-0 md:border-l" : ""}`}>
                  <PostCard post={p} lang={lang} minRead={b.minRead} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </article>
  );
}
