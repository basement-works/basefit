import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AdminBar } from "@/components/admin/admin-bar";
import { PostEditor } from "@/components/admin/post-editor";
import { requireAdmin } from "@/lib/admin/auth";
import { getPost } from "@/lib/blog/posts";

export default function EditPostPage({ params }: PageProps<"/admin/edit/[slug]">) {
  return (
    <Suspense fallback={<div className="h-[var(--admin-bar-h)] border-b border-line" />}>
      <EditPost params={params} />
    </Suspense>
  );
}

async function EditPost({ params }: { params: PageProps<"/admin/edit/[slug]">["params"] }) {
  await requireAdmin();
  const { slug } = await params;
  const post = await getPost(slug, { drafts: true });
  if (!post) notFound();
  return (
    <>
      <AdminBar crumb={post.slug} />
      {/* Keyed by slug so opening another post starts a fresh editor. */}
      <PostEditor key={post.slug} post={post} today={post.date} />
    </>
  );
}
