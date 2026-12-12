export type Author = {
  name: string;
  role?: string;
  /** Public URL of the author photo, e.g. /blog/uploads/jane-3fa1.webp */
  avatar?: string;
};

export type PostMeta = {
  slug: string;
  title: string;
  excerpt: string;
  /** Publication date, YYYY-MM-DD. */
  date: string;
  author: Author;
  banner?: string;
  bannerAlt?: string;
  tags: string[];
  draft: boolean;
  readingMinutes: number;
};

export type Post = PostMeta & {
  /** Article body as Markdown. */
  body: string;
};

/** What the editor sends when saving. */
export type PostInput = Omit<Post, "readingMinutes"> & {
  /** The slug the post had when it was opened, so a rename moves the file. */
  previousSlug?: string;
};

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function readingMinutes(markdown: string) {
  const words = markdown.replace(/[#>*_`~\-[\]()!]/g, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}
