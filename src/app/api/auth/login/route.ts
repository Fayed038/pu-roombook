import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { audit, LOCKOUT, rateLimit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe, userAgent } from "@/lib/http";
import { loginSchema } from "@/lib/validation";
import { z } from "zod";

const schema = loginSchema.extend({ next: z.string().max(200).optional() });

/** Only allow redirecting to our own pages (prevents open-redirect phishing). */
function safeNext(next: string | undefined, role: string) {
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\")) {
    if (next.startsWith("/admin") && role !== "admin") return "/rooms";
    return next;
  }
  return role === "admin" ? "/admin" : "/rooms";
}

export const POST = safe(async (req: NextRequest) => {
  const ip = clientIp(req);
  const ua = userAgent(req);

  // Per-network limit (campus Wi-Fi shares one IP, so it's generous); per-account
  // brute force is stopped separately by the lockout below.
  const ipLimit = await rateLimit(`login:ip:${ip}`, 100, 900);
  if (!ipLimit.ok) {
    await audit({ action: "auth.rate_limited", details: { route: "login" }, ip, userAgent: ua });
    return fail(429, `Too many login attempts from your network. Try again in ${Math.ceil(ipLimit.retryAfter / 60)} min.`);
  }

  const body = await readBody(req, schema);
  if (body.response) return body.response;
  const { email, password, next } = body.data;

  const rows = await sql<
    { id: string; password_hash: string; role: string; is_active: boolean; failed_logins: number; locked_until: Date | null }[]
  >`select id, password_hash, role, is_active, failed_logins, locked_until from users where email = ${email}`;
  const user = rows[0];

  // Locked account: refuse without even checking the password
  if (user?.locked_until && user.locked_until.getTime() > Date.now()) {
    const mins = Math.ceil((user.locked_until.getTime() - Date.now()) / 60000);
    return fail(423, `This account is temporarily locked after too many failed attempts. Try again in ${mins} min.`, { locked: true });
  }

  const valid = await verifyPassword(password, user?.password_hash ?? null); // constant-time even if user is missing

  if (!user || !valid || !user.is_active) {
    if (user) {
      const failures = user.failed_logins + 1;
      const lock = failures >= LOCKOUT.maxFailures;
      await sql`
        update users set
          failed_logins = ${lock ? 0 : failures},
          locked_until = ${lock ? new Date(Date.now() + LOCKOUT.minutes * 60000) : null}
        where id = ${user.id}`;
      await audit({ action: "auth.login_failed", actorId: user.id, details: { email, attempt: failures }, ip, userAgent: ua });
      if (lock) {
        await audit({ action: "auth.account_locked", actorId: user.id, targetType: "user", targetId: user.id, details: { minutes: LOCKOUT.minutes }, ip, userAgent: ua });
        return fail(423, `Too many failed attempts. For your safety this account is locked for ${LOCKOUT.minutes} minutes.`, { locked: true });
      }
    } else {
      await audit({ action: "auth.login_failed", details: { email, unknownEmail: true }, ip, userAgent: ua });
    }
    return fail(401, "Invalid email or password");
  }

  await sql`update users set failed_logins = 0, locked_until = null, last_login_at = now() where id = ${user.id}`;
  await createSession(user.id, req); // brand-new session id on every login (prevents session fixation)
  await audit({ action: "auth.login", actorId: user.id, ip, userAgent: ua });
  return json({ ok: true, redirect: safeNext(next, user.role) });
});
