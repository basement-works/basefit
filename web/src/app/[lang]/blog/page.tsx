import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { Banner, Byline, PostCard, Tags } from "@/components/blog/parts";
import { listPosts } from "@/lib/blog/posts";
import { getDict, hasLocale, localePath } from "@/lib/i18n";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: PageProps<"/[lang]/blog">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  return {
    title: "Blog",
    description: getDict(lang).meta.blogDescription,
    alternates: { languages: { en: "/blog", id: "/id/blog" }, types: { "application/rss+xml": "/blog/rss.xml" } },
  };
}

export default async function BlogIndex({ params }: PageProps<"/[lang]/blog">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = getDict(lang);
  const b = t.blog;
  const posts = await listPosts();
  const [featured, ...rest] = posts;

  return (
    <>
      <Nav lang={lang} t={t.nav} />
      <main id="main" tabIndex={-1} className="pt-[var(--nav-h)] outline-none">
        <section aria-labelledby="blog-title">
          <div className="frame">
            <div className="grid border-b border-line md:grid-cols-2">
              <div className="px-5 pt-16 pb-10 sm:px-10 sm:pt-24">
                <p className="label">{b.label}</p>
                <h1 id="blog-title" className="mt-6 text-[clamp(2.4rem,6vw,4.25rem)] leading-[1] font-semibold tracking-[-0.045em]">
                  {b.title[0]}
                  <span className="ember-text">{b.title[1]}</span>
                  {b.title[2]}
                </h1>
              </div>
              <div className="flex items-end px-5 pb-10 sm:px-10">
                <p className="max-w-[30rem] text-[16px] leading-relaxed text-muted text-pretty">{b.lede}</p>
              </div>
            </div>

            {!featured ? (
              <p className="px-5 py-24 text-center text-[15px] text-muted sm:px-10">{b.empty}</p>
            ) : (
              <>
                <article className="group relative grid border-b border-line lg:grid-cols-[1.25fr_1fr]">
                  <div className="p-5 sm:p-10 lg:border-r lg:border-line">
                    <Banner post={featured} priority sizes="(min-width: 1024px) 640px, 100vw" className="rounded-lg border border-line" />
                  </div>
                  <div className="flex flex-col px-5 pb-10 sm:px-10 lg:py-10">
                    <div className="flex items-center gap-3">
                      <span className="chip">
                        <span className="size-1.5 rounded-full bg-e2" aria-hidden />
                        {b.latest}
                      </span>
                      <Tags tags={featured.tags.slice(0, 2)} />
                    </div>
                    <h2 className="mt-6 text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.035em] text-balance">
                      <Link href={localePath(lang, `/blog/${featured.slug}`)} className="after:absolute after:inset-0 group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-[6px]">
                        {featured.title}
                      </Link>
                    </h2>
                    {featured.excerpt && <p className="mt-4 text-[16px] leading-relaxed text-muted text-pretty">{featured.excerpt}</p>}
                    <div className="mt-auto pt-8">
                      <Byline post={featured} lang={lang} minRead={b.minRead} />
                    </div>
                  </div>
                </article>

                {rest.length > 0 && (
                  <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
                    {rest.map((p, i) => (
                      <li
                        key={p.slug}
                        className={`border-line px-5 py-10 sm:px-10 ${i > 0 ? "border-t" : ""} ${i === 1 ? "sm:border-t-0" : ""} ${i === 2 ? "lg:border-t-0" : ""} ${i % 2 ? "sm:border-l" : ""} ${i % 3 ? "lg:border-l" : "lg:border-l-0"}`}
                      >
                        <PostCard post={p} lang={lang} minRead={b.minRead} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </section>
      </main>
      <Footer lang={lang} t={t.footer} />
    </>
  );
}
