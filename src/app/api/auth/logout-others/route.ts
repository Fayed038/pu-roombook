import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { apiUser } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, fail, isSameOrigin, json, safe } from "@/lib/http";

/** "Sign out of all other devices" — revokes every session except this one. */
export const POST = safe(async (req: NextRequest) => {
  if (!isSameOrigin(req)) return fail(403, "Cross-site request blocked");
  const g = await apiUser();
  if (g.response) return g.response;
  const removed = await sql`delete from sessions where user_id = ${g.user.id} and id <> ${g.user.session_id} returning id`;
  await audit({ action: "auth.logout_all", actorId: g.user.id, details: { sessionsRevoked: removed.length }, ip: clientIp(req) });
  return json({ ok: true, revoked: removed.length });
});
