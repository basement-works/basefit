import { isAdmin } from "@/lib/admin/auth";
import { saveImage, StoreError } from "@/lib/admin/store";

/** Image upload for the editor: banner, author photo and inline images. */
export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: "Sign in again." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No image received." }, { status: 400 });

  try {
    const url = await saveImage(file, String(form?.get("name") ?? file.name));
    return Response.json({ url });
  } catch (e) {
    return Response.json({ error: e instanceof StoreError ? e.message : "Upload failed." }, { status: 400 });
  }
}
