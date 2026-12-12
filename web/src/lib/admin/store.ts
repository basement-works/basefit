import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { CONTENT_DIR } from "@/lib/blog/posts";
import { SLUG_RE, type PostInput } from "@/lib/blog/types";

/*
 * Where saves go.
 *
 * - Locally (`pnpm dev`): straight to disk, web/content/blog and web/public/blog/uploads.
 *   Commit them like any other change.
 * - In production, the site's disk is read-only. Set GITHUB_TOKEN (contents: write on the
 *   repo) and saves are committed through the GitHub API instead; the next deploy publishes them.
 *
 * Paths below are relative to the web/ folder.
 */

export const UPLOAD_DIR = "public/blog/uploads";
export const UPLOAD_URL = "/blog/uploads";

const github = () => {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;
  return {
    token,
    repo: process.env.GITHUB_REPO || "basement-works/basefit",
    branch: process.env.GITHUB_BRANCH || "main",
    // Folder of the Next.js app inside the repository.
    root: (process.env.GITHUB_CONTENT_ROOT ?? "web").replace(/^\/|\/$/g, ""),
  };
};

export type StoreMode = "disk" | "github" | "read-only";

export function storeMode(): StoreMode {
  if (github()) return "github";
  // Vercel and similar hosts: the deployment's files can't be changed at runtime.
  if (process.env.VERCEL) return "read-only";
  return "disk";
}

class StoreError extends Error {}

/* ------------------------------------------------------------------ github */

async function gh(method: string, file: string, body?: object) {
  const g = github()!;
  const url = `https://api.github.com/repos/${g.repo}/contents/${[g.root, file].filter(Boolean).join("/")}`;
  const res = await fetch(method === "GET" ? `${url}?ref=${encodeURIComponent(g.branch)}` : url, {
    method,
    headers: { Authorization: `Bearer ${g.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    body: body ? JSON.stringify({ branch: g.branch, ...body }) : undefined,
    cache: "no-store",
  });
  if (method === "GET" && res.status === 404) return null;
  if (!res.ok) throw new StoreError(`GitHub refused the change (${res.status}). Check GITHUB_TOKEN and GITHUB_REPO.`);
  return res.json();
}

async function ghSha(file: string): Promise<string | undefined> {
  return ((await gh("GET", file)) as { sha?: string } | null)?.sha;
}

async function ghPut(file: string, content: Buffer, message: string) {
  await gh("PUT", file, { message, content: content.toString("base64"), sha: await ghSha(file) });
}

async function ghDelete(file: string, message: string) {
  const sha = await ghSha(file);
  if (sha) await gh("DELETE", file, { message, sha });
}

/* ------------------------------------------------------------------- write */

async function put(file: string, content: Buffer, message: string) {
  const mode = storeMode();
  if (mode === "read-only") throw new StoreError("This deployment can’t save files. Run the admin locally, or set GITHUB_TOKEN to publish through GitHub.");
  if (mode === "github") return ghPut(file, content, message);
  const full = path.join(/* turbopackIgnore: true */ process.cwd(), file);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, content);
}

async function remove(file: string, message: string) {
  const mode = storeMode();
  if (mode === "read-only") throw new StoreError("This deployment can’t change files.");
  if (mode === "github") return ghDelete(file, message);
  await rm(path.join(/* turbopackIgnore: true */ process.cwd(), file), { force: true });
}

export async function exists(slug: string) {
  if (storeMode() === "github") return !!(await ghSha(`${CONTENT_DIR}/${slug}.md`));
  try {
    await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), CONTENT_DIR, `${slug}.md`));
    return true;
  } catch {
    return false;
  }
}

export function toMarkdownFile(p: PostInput) {
  const data: Record<string, unknown> = {
    title: p.title,
    excerpt: p.excerpt,
    date: p.date,
    author: Object.fromEntries(Object.entries(p.author).filter(([, v]) => v)),
    tags: p.tags,
    draft: p.draft,
  };
  if (p.banner) data.banner = p.banner;
  if (p.bannerAlt) data.bannerAlt = p.bannerAlt;
  return matter.stringify(`${p.body.trim()}\n`, data);
}

export async function savePostFile(p: PostInput) {
  if (!SLUG_RE.test(p.slug)) throw new StoreError("The URL slug may only use a–z, 0–9 and dashes.");
  const verb = p.previousSlug ? "Update" : "Add";
  await put(`${CONTENT_DIR}/${p.slug}.md`, Buffer.from(toMarkdownFile(p), "utf8"), `blog: ${verb.toLowerCase()} “${p.title}”`);
  if (p.previousSlug && p.previousSlug !== p.slug && SLUG_RE.test(p.previousSlug)) {
    await remove(`${CONTENT_DIR}/${p.previousSlug}.md`, `blog: rename ${p.previousSlug} → ${p.slug}`);
  }
}

export async function deletePostFile(slug: string) {
  if (!SLUG_RE.test(slug)) throw new StoreError("Unknown post.");
  await remove(`${CONTENT_DIR}/${slug}.md`, `blog: delete ${slug}`);
}

/* ------------------------------------------------------------------ images */

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Saves an uploaded image and returns its public URL. SVG is refused: it can carry scripts. */
export async function saveImage(file: File, hint: string): Promise<string> {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) throw new StoreError("Use a PNG, JPG, WebP, GIF or AVIF image.");
  if (file.size > MAX_IMAGE_BYTES) throw new StoreError("Images can be up to 8 MB.");
  const base = hint.replace(/\.[a-z0-9]+$/i, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "image";
  const name = `${base}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  await put(`${UPLOAD_DIR}/${name}`, Buffer.from(await file.arrayBuffer()), `blog: upload ${name}`);
  return `${UPLOAD_URL}/${name}`;
}

export { StoreError };
