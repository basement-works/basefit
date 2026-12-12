/** Uploads one image through the admin route and returns its public URL. */
export async function uploadImage(file: File, name?: string): Promise<string> {
  const body = new FormData();
  body.append("file", file);
  if (name) body.append("name", name);
  const res = await fetch("/api/admin/upload", { method: "POST", body });
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "Upload failed.");
  return data.url;
}
