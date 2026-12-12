import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";

/**
 * Markdown → HTML for the article page. Raw HTML inside the Markdown is dropped
 * (remark-rehype without allowDangerousHtml), so a post can never inject scripts.
 */
export async function renderMarkdown(markdown: string): Promise<string> {
  const file = await unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeSlug).use(rehypeStringify).process(markdown);
  return String(file);
}

