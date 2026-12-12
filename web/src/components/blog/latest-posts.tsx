import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listPosts } from "@/lib/blog/posts";
import { PostCard } from "./parts";
import { localePath, type Dict, type Locale } from "@/lib/i18n";

/** "005 · From the blog" on the landing page. Hidden until there is something to show. */
export async function LatestPosts({ lang, t }: { lang: Locale; t: Dict["blog"] }) {
  const posts = (await listPosts()).slice(0, 3);
  if (!posts.length) return null;
  return (
    <section aria-labelledby="blog" className="border-t border-line">
      <div className="frame">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-line px-5 pt-14 pb-10 sm:px-10 sm:pt-20">
          <div>
            <p className="label">005</p>
            <h2 id="blog" className="mt-6 text-[clamp(2rem,4.4vw,3.25rem)] leading-[1.05] font-semibold tracking-[-0.035em]">
              {t.fromBlog}
            </h2>
          </div>
          <Link href={localePath(lang, "/blog")} className="btn btn-secondary">
            {t.allPosts} <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
        <ul className="grid md:grid-cols-3">
          {posts.map((p, i) => (
            <li key={p.slug} className={`px-5 py-10 sm:px-10 ${i ? "border-t border-line md:border-t-0 md:border-l" : ""}`}>
              <PostCard post={p} lang={lang} minRead={t.minRead} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
