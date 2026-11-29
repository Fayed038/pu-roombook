import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { NextRequest } from "next/server";
import { sql } from "./db";
import { audit } from "./security";
import { clientIp, fail, userAgent } from "./http";

export type Role = "user" | "admin";
export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  account_type: string;
  club_name: string | null;
  department: string | null;
  student_id: string | null;
  session_id: string;
};

const IS_PROD = process.env.NODE_ENV === "production";
// "__Host-" cookies are only accepted by browsers over HTTPS, with Path=/ and
// no Domain — so a sub-domain or plain-HTTP page can never overwrite them.
export const SESSION_COOKIE = IS_PROD ? "__Host-pu_session" : "pu_session";
const SESSION_DAYS = 7;
export const BCRYPT_ROUNDS = 12;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

// A real hash used when the email doesn't exist, so a failed login takes the
// same time either way (prevents discovering which emails are registered).
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-password", BCRYPT_ROUNDS);

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, BCRYPT_ROUNDS);
}
export async function verifyPassword(pw: string, hash: string | null) {
  return bcrypt.compare(pw, hash ?? DUMMY_HASH);
}

/** Create a server-side session and set the cookie. Call only from route handlers. */
export async function createSession(userId: string, req: NextRequest) {
  const token = randomBytes(32).toString("base64url"); // 256 bits of randomness
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await sql`
    insert into sessions (id, user_id, expires_at, ip, user_agent)
    values (${sha256(token)}, ${userId}, ${expires}, ${clientIp(req)}, ${userAgent(req)})`;
  // opportunistic cleanup of expired sessions
  await sql`delete from sessions where expires_at < now()`;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, // JavaScript (and therefore XSS) can't read it
    secure: IS_PROD, // HTTPS only
    sameSite: "lax", // not sent on cross-site POSTs
    path: "/",
    expires,
    priority: "high",
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await sql`delete from sessions where id = ${sha256(token)}`;
  jar.delete(SESSION_COOKIE);
}

/** The logged-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const id = sha256(token);
  const rows = await sql<(SessionUser & { last_seen_at: Date })[]>`
    select u.id, u.name, u.email, u.role, u.account_type, u.club_name, u.department, u.student_id,
           s.id as session_id, s.last_seen_at
    from sessions s join users u on u.id = s.user_id
    where s.id = ${id} and s.expires_at > now() and u.is_active`;
  const user = rows[0];
  if (!user) return null;
  if (Date.now() - new Date(user.last_seen_at).getTime() > 5 * 60_000) {
    await sql`update sessions set last_seen_at = now() where id = ${id}`;
  }
  const { last_seen_at: _ignored, ...rest } = user;
  return rest;
});

// ---------- Page guards (server components) ------------------------------
export async function requireUser(nextPath = "/rooms"): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

/** Admin pages: not logged in -> login; logged in but not admin -> real HTTP 403. */
export async function requireAdmin(nextPath = "/admin"): Promise<SessionUser> {
  const user = await requireUser(nextPath);
  if (user.role !== "admin") {
    await audit({ action: "security.forbidden", actorId: user.id, details: { page: nextPath } });
    forbidden();
  }
  return user;
}

// ---------- API guards (route handlers) ----------------------------------
type Guard = { user: SessionUser; response?: undefined } | { user?: undefined; response: Response };

export async function apiUser(): Promise<Guard> {
  const user = await getCurrentUser();
  if (!user) return { response: fail(401, "Please log in first") };
  return { user };
}

export async function apiAdmin(req: NextRequest): Promise<Guard> {
  const user = await getCurrentUser();
  if (!user) return { response: fail(401, "Please log in first") };
  if (user.role !== "admin") {
    await audit({
      action: "security.forbidden",
      actorId: user.id,
      details: { api: req.nextUrl.pathname, method: req.method },
      ip: clientIp(req),
      userAgent: userAgent(req),
    });
    return { response: fail(403, "Admins only. This attempt has been logged.") };
  }
  return { user };
}
