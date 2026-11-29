import type { NextRequest } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { apiAdmin } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const schema = z.object({ action: z.enum(["unlock", "deactivate", "activate"]) });

export const POST = safe(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const g = await apiAdmin(req);
  if (g.response) return g.response;
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return fail(404, "User not found");
  const body = await readBody(req, schema);
  if (body.response) return body.response;
  const { action } = body.data;

  const [target] = await sql<{ id: string; role: string }[]>`select id, role from users where id = ${id}`;
  if (!target) return fail(404, "User not found");
  if (action !== "unlock" && (target.id === g.user.id || target.role === "admin"))
    return fail(403, "Admin accounts can't be deactivated from here");

  if (action === "unlock") {
    await sql`update users set failed_logins = 0, locked_until = null where id = ${id}`;
    await sql`delete from rate_limits where key like ${"loginfail:" + id + "%"}`; // network locks too
    await audit({ action: "user.unlocked", actorId: g.user.id, targetType: "user", targetId: id, ip: clientIp(req) });
  } else if (action === "deactivate") {
    await sql`update users set is_active = false where id = ${id}`;
    await sql`delete from sessions where user_id = ${id}`; // kick them out immediately
    await audit({ action: "user.deactivated", actorId: g.user.id, targetType: "user", targetId: id, ip: clientIp(req) });
  } else {
    await sql`update users set is_active = true where id = ${id}`;
    await audit({ action: "user.activated", actorId: g.user.id, targetType: "user", targetId: id, ip: clientIp(req) });
  }
  return json({ ok: true });
});
