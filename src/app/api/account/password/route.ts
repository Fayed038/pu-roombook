import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { apiUser, hashPassword, verifyPassword } from "@/lib/auth";
import { audit, rateLimit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe } from "@/lib/http";
import { changePasswordSchema } from "@/lib/validation";

export const POST = safe(async (req: NextRequest) => {
  const g = await apiUser();
  if (g.response) return g.response;
  const limit = await rateLimit(`pwchange:${g.user.id}`, 5, 900);
  if (!limit.ok) return fail(429, "Too many attempts. Try again later.");

  const body = await readBody(req, changePasswordSchema);
  if (body.response) return body.response;

  const [row] = await sql<{ password_hash: string }[]>`select password_hash from users where id = ${g.user.id}`;
  if (!(await verifyPassword(body.data.currentPassword, row.password_hash)))
    return fail(401, "Current password is incorrect", { fields: { currentPassword: "Incorrect password" } });

  await sql`update users set password_hash = ${await hashPassword(body.data.newPassword)}, password_changed_at = now() where id = ${g.user.id}`;
  // Changing the password kicks out every other device
  await sql`delete from sessions where user_id = ${g.user.id} and id <> ${g.user.session_id}`;
  await audit({ action: "auth.password_changed", actorId: g.user.id, ip: clientIp(req) });
  return json({ ok: true });
});
