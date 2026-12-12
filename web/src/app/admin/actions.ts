"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, endSession, requireAdmin, startSession } from "@/lib/admin/auth";
import { deletePostFile, exists, savePostFile, storeMode, StoreError } from "@/lib/admin/store";
import { SLUG_RE, type PostInput } from "@/lib/blog/types";

export type LoginState = { error?: string };

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const password = String(form.get("password") ?? "");
  if (!process.env.ADMIN_PASSWORD) return { error: "Admin is turned off. Set ADMIN_PASSWORD to enable it." };
  if (!checkPassword(password)) {
    // A small, fixed delay makes guessing slow without making real logins feel slow.
    await new Promise((r) => setTimeout(r, 600));
    return { error: "That password isn’t right." };
  }
  await startSession();
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}

export type SaveResult = { ok: true; slug: string; mode: ReturnType<typeof storeMode> } | { ok: false; error: string };

/** Images must be ones we uploaded, or https. Anything else (javascript:, data:) is dropped. */
const safeUrl = (u?: string) => (u && (u.startsWith("/blog/uploads/") || /^https:\/\/[^\s"'<>]+$/.test(u)) ? u : undefined);

export async function savePost(input: PostInput): Promise<SaveResult> {
  await requireAdmin();

  const title = input.title?.trim();
  const slug = input.slug?.trim();
  if (!title) return { ok: false, error: "Give the post a title." };
  if (!slug || !SLUG_RE.test(slug)) return { ok: false, error: "The URL slug may only use a–z, 0–9 and dashes." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { ok: false, error: "Pick a publish date." };
  if (!input.author?.name?.trim()) return { ok: false, error: "Add the author’s name." };

  const renamed = !input.previousSlug || input.previousSlug !== slug;
  if (renamed && (await exists(slug))) return { ok: false, error: `Another post already uses “/blog/${slug}”. Choose a different slug.` };

  try {
    await savePostFile({
      ...input,
      title,
      slug,
      excerpt: input.excerpt?.trim() ?? "",
      banner: safeUrl(input.banner),
      bannerAlt: input.bannerAlt?.trim() || undefined,
      author: { name: input.author.name.trim(), role: input.author.role?.trim() || undefined, avatar: safeUrl(input.author.avatar) },
      tags: (input.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 8),
      draft: !!input.draft,
      body: input.body ?? "",
    });
  } catch (e) {
    return { ok: false, error: e instanceof StoreError ? e.message : "Saving failed. Try again." };
  }

  updateTag("posts");
  return { ok: true, slug, mode: storeMode() };
}

export async function deletePost(slug: string) {
  await requireAdmin();
  try {
    await deletePostFile(slug);
  } catch (e) {
    return { ok: false as const, error: e instanceof StoreError ? e.message : "Deleting failed. Try again." };
  }
  updateTag("posts");
  redirect("/admin");
}
