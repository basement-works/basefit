import { listPosts } from "@/lib/blog/posts";
import { site } from "@/lib/site";
import { LOCALES } from "@/lib/i18n";

// One static feed per language, rebuilt when posts change.
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET(_req: Request, { params }: RouteContext<"/[lang]/blog/rss.xml">) {
  const { lang } = await params;
  const base = lang === "id" ? `${site.url}/id` : site.url;
  const posts = await listPosts();
  const items = posts
    .map((p) => {
      const url = `${base}/blog/${p.slug}`;
      return `<item><title>${esc(p.title)}</title><link>${url}</link><guid>${url}</guid><pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate><author>${esc(p.author.name)}</author><description>${esc(p.excerpt)}</description></item>`;
    })
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Basefit blog</title><link>${base}/blog</link><description>News, releases and guides from the people who make Basefit.</description>${items}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
