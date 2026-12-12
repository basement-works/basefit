import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife, cacheTag } from "next/cache";
import { readingMinutes, SLUG_RE, type Post, type PostMeta } from "./types";

/*
 * Posts live as Markdown files in web/content/blog/<slug>.md, with frontmatter for
 * everything that isn't the body. They ship with the site, so reading is cached
 * until a save invalidates the "posts" tag.
 */

export const CONTENT_DIR = "content/blog";
export const contentDir = () => path.join(process.cwd(), CONTENT_DIR);

const str = (v: unknown) => (typeof v === "string" ? v : v instanceof Date ? v.toISOString().slice(0, 10) : "");

function parse(slug: string, raw: string): Post {
  const { data, content } = matter(raw);
  const author = (data.author ?? {}) as Record<string, unknown>;
  return {
    slug,
    title: str(data.title) || slug,
    excerpt: str(data.excerpt),
    date: str(data.date) || "1970-01-01",
    author: { name: str(author.name) || "Basement Works", role: str(author.role) || undefined, avatar: str(author.avatar) || undefined },
    banner: str(data.banner) || undefined,
    bannerAlt: str(data.bannerAlt) || undefined,
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    draft: data.draft === true,
    body: content.trim(),
    readingMinutes: readingMinutes(content),
  };
}

async function readAll(): Promise<Post[]> {
  let files: string[] = [];
  try {
    files = await readdir(contentDir());
  } catch {
    return [];
  }
  const posts = await Promise.all(
    files
      .filter((f) => f.endsWith(".md") && SLUG_RE.test(f.slice(0, -3)))
      .map(async (f) => parse(f.slice(0, -3), await readFile(path.join(contentDir(), f), "utf8"))),
  );
  // Newest first; same day falls back to title so the order is stable.
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

const meta = (p: Post): PostMeta => {
  const { body, ...m } = p;
  void body;
  return m;
};

/** Published posts for the public site. */
export async function listPosts(): Promise<PostMeta[]> {
  "use cache";
  cacheLife("max");
  cacheTag("posts");
  return (await readAll()).filter((p) => !p.draft).map(meta);
}

/** Every post, drafts included — for the admin. */
export async function listAllPosts(): Promise<PostMeta[]> {
  "use cache";
  cacheLife("max");
  cacheTag("posts");
  return (await readAll()).map(meta);
}

export async function getPost(slug: string, opts: { drafts?: boolean } = {}): Promise<Post | null> {
  "use cache";
  cacheLife("max");
  cacheTag("posts");
  if (!SLUG_RE.test(slug)) return null;
  try {
    const post = parse(slug, await readFile(path.join(contentDir(), `${slug}.md`), "utf8"));
    return post.draft && !opts.drafts ? null : post;
  } catch {
    return null;
  }
}
