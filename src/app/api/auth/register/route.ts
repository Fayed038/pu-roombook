import type { NextRequest } from "next/server";
import { sql, pgCode, PG } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { audit, rateLimit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe, userAgent } from "@/lib/http";
import { registerSchema } from "@/lib/validation";

export const POST = safe(async (req: NextRequest) => {
  const ip = clientIp(req);
  // Generous enough for a whole campus behind one NAT address, tight enough to stop bots
  const limit = await rateLimit(`register:${ip}`, 20, 600);
  if (!limit.ok) {
    await audit({ action: "auth.rate_limited", details: { route: "register" }, ip });
    return fail(429, `Too many sign-ups from this network. Try again in ${Math.ceil(limit.retryAfter / 60)} min.`);
  }

  const body = await readBody(req, registerSchema);
  if (body.response) return body.response;
  const d = body.data;

  // Optional: restrict sign-ups to university email domains (e.g. "pu.edu.bd")
  const allowed = (process.env.ALLOWED_EMAIL_DOMAINS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length && !allowed.some((dom) => d.email.endsWith("@" + dom))) {
    return fail(422, `Please use your university email (${allowed.map((a) => "@" + a).join(", ")})`, {
      fields: { email: "Use your university email" },
    });
  }

  try {
    const [user] = await sql<{ id: string }[]>`
      insert into users (name, email, password_hash, account_type, student_id, department, club_name)
      values (${d.name}, ${d.email}, ${await hashPassword(d.password)}, ${d.accountType},
              ${d.studentId ?? null}, ${d.department ?? null}, ${d.accountType === "club" ? d.clubName ?? null : null})
      returning id`;
    await createSession(user.id, req);
    await audit({ action: "auth.register", actorId: user.id, targetType: "user", targetId: user.id, ip, userAgent: userAgent(req) });
    return json({ ok: true, redirect: "/rooms" }, 201);
  } catch (err) {
    if (pgCode(err) === PG.UNIQUE_VIOLATION)
      return fail(409, "An account with this email already exists. Try logging in.", { fields: { email: "Already registered" } });
    throw err;
  }
});
