import { NextResponse, type NextRequest } from "next/server";

/*
 * English lives at the plain URLs (/blog), Indonesian under /id (/id/blog).
 * Plain URLs are rewritten to /en internally, because every public page sits in app/[lang].
 * The language a visitor picks is kept in the "lang" cookie; on a first visit the
 * browser's Accept-Language decides.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // /en/... is never shown: send it to the plain URL.
  if (pathname === "/en" || pathname.startsWith("/en/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url);
  }
  if (pathname === "/id" || pathname.startsWith("/id/")) return;

  const saved = request.cookies.get("lang")?.value;
  const prefersId = !saved && /^id\b/i.test(request.headers.get("accept-language") ?? "");
  if (saved === "id" || prefersId) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/id" : `/id${pathname}`;
    return NextResponse.redirect(url);
  }

  return NextResponse.rewrite(new URL(`/en${pathname === "/" ? "" : pathname}${search}`, request.url));
}

export const config = {
  // Skip the admin, APIs, Next internals, generated icons/images and any file with an
  // extension (uploads, favicon) — except the RSS feed.
  matcher: ["/((?!admin|api|_next|apple-icon|opengraph-image|icon|manifest|.*\\..*).*)", "/blog/rss.xml"],
};
