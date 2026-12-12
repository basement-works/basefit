import { Suspense } from "react";
import { connection } from "next/server";
import { AdminBar } from "@/components/admin/admin-bar";
import { PostEditor } from "@/components/admin/post-editor";
import { requireAdmin } from "@/lib/admin/auth";

export default function NewPostPage() {
  return (
    <Suspense fallback={<div className="h-[var(--admin-bar-h)] border-b border-line" />}>
      <NewPost />
    </Suspense>
  );
}

async function NewPost() {
  await requireAdmin();
  await connection();
  // Runs per request (after reading the session), so "today" is the real today.
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <AdminBar crumb="new post" />
      <PostEditor today={today} />
    </>
  );
}
