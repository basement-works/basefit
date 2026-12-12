import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

/*
 * One shared admin password (ADMIN_PASSWORD). A successful login sets an httpOnly
 * cookie "<expiry>.<hmac>" signed with ADMIN_SECRET (or a key derived from the
 * password), so changing the password signs everyone out.
 */

const COOKIE = "bf_admin";
const MAX_AGE = 60 * 60 * 24 * 14; // 14 days

export const adminEnabled = () => !!process.env.ADMIN_PASSWORD;

function key() {
  const secret = process.env.ADMIN_SECRET || `basefit-admin:${process.env.ADMIN_PASSWORD ?? ""}`;
  return createHash("sha256").update(secret).digest();
}

const sign = (value: string) => createHmac("sha256", key()).update(value).digest("base64url");

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkPassword(input: string) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  // Compare digests so the length of the real password doesn't leak.
  const h = (s: string) => createHash("sha256").update(s).digest("hex");
  return safeEqual(h(input), h(expected));
}

export async function startSession() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  if (!adminEnabled()) return false;
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return false;
  const [exp, mac] = raw.split(".");
  if (!exp || !mac || !safeEqual(mac, sign(exp))) return false;
  // Expiry depends on the current time, so this must run per request.
  await connection();
  return Number(exp) * 1000 > Date.now();
}

/** Call at the top of every admin page component, server action and route handler. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}
