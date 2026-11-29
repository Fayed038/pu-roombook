import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { audit, failKey, LOCKOUT, peekCount, rateLimit } from "@/lib/security";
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

const mins = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));

export const POST = safe(async (req: NextRequest) => {
  const ip = clientIp(req);
  const ua = userAgent(req);

  // Per-network limit (campus Wi-Fi shares one IP, so it's generous)
  const ipLimit = await rateLimit(`login:ip:${ip}`, 100, 900);
  if (!ipLimit.ok) {
    await audit({ action: "auth.rate_limited", details: { route: "login" }, ip, userAgent: ua });
    return fail(429, `Too many login attempts from your network. Try again in ${mins(ipLimit.retryAfter)} min.`);
  }

  const body = await readBody(req, schema);
  if (body.response) return body.response;
  const { email, password, next } = body.data;

  const rows = await sql<{ id: string; password_hash: string; role: string; is_active: boolean; locked_until: Date | null }[]>`
    select id, password_hash, role, is_active, locked_until from users where email = ${email}`;
  const user = rows[0];
  const lockWindow = LOCKOUT.minutes * 60;

  if (user) {
    // Locked everywhere (distributed attack, or locked by policy)
    if (user.locked_until && user.locked_until.getTime() > Date.now()) {
      return fail(423, `This account is temporarily locked after too many failed attempts. Try again in ${mins((user.locked_until.getTime() - Date.now()) / 1000)} min.`, { locked: true });
    }
    // Locked for this network only
    const local = await peekCount(failKey(user.id, ip), lockWindow);
    if (local.count >= LOCKOUT.perNetwork) {
      return fail(423, `Too many failed attempts from this network. This account is locked here for ${mins(local.retryAfter)} min.`, { locked: true });
    }
  }

  const valid = await verifyPassword(password, user?.password_hash ?? null); // constant-time even if user is missing

  if (!user || !valid || !user.is_active) {
    if (user) {
      const local = await rateLimit(failKey(user.id, ip), LOCKOUT.perNetwork, lockWindow);
      const global = await rateLimit(failKey(user.id), LOCKOUT.perAccount, LOCKOUT.accountWindowMinutes * 60);
      await audit({ action: "auth.login_failed", actorId: user.id, details: { email, attemptFromThisNetwork: local.count }, ip, userAgent: ua });

      if (!global.ok) {
        await sql`update users set locked_until = ${new Date(Date.now() + lockWindow * 1000)} where id = ${user.id}`;
        await audit({ action: "auth.account_locked", actorId: user.id, targetType: "user", targetId: user.id, details: { scope: "all networks", minutes: LOCKOUT.minutes }, ip, userAgent: ua });
        return fail(423, `Too many failed attempts. For your safety this account is locked for ${LOCKOUT.minutes} minutes.`, { locked: true });
      }
      if (local.count >= LOCKOUT.perNetwork) {
        await audit({ action: "auth.account_locked", actorId: user.id, targetType: "user", targetId: user.id, details: { scope: "this network", minutes: LOCKOUT.minutes }, ip, userAgent: ua });
        return fail(423, `Too many failed attempts. For your safety this account is locked on this network for ${LOCKOUT.minutes} minutes.`, { locked: true });
      }
    } else {
      await audit({ action: "auth.login_failed", details: { email, unknownEmail: true }, ip, userAgent: ua });
    }
    return fail(401, "Invalid email or password");
  }

  await sql`delete from rate_limits where key = ${failKey(user.id, ip)}`;
  await sql`update users set failed_logins = 0, locked_until = null, last_login_at = now() where id = ${user.id}`;
  await createSession(user.id, req); // brand-new session id on every login (prevents session fixation)
  await audit({ action: "auth.login", actorId: user.id, ip, userAgent: ua });
  return json({ ok: true, redirect: safeNext(next, user.role) });
});
