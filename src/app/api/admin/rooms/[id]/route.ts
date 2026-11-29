import type { NextRequest } from "next/server";
import { sql, pgCode, PG } from "@/lib/db";
import { apiAdmin } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe } from "@/lib/http";
import { roomSchema, uuidSchema } from "@/lib/validation";

export const PUT = safe(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const g = await apiAdmin(req);
  if (g.response) return g.response;
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return fail(404, "Room not found");
  const body = await readBody(req, roomSchema);
  if (body.response) return body.response;
  const r = body.data;
  try {
    const rows = await sql`
      update rooms set code = ${r.code}, name = ${r.name}, building = ${r.building}, floor = ${r.floor},
        type = ${r.type}, capacity = ${r.capacity}, facilities = ${r.facilities}, description = ${r.description ?? null},
        is_active = ${r.isActive}, updated_at = now()
      where id = ${id} returning id`;
    if (!rows.length) return fail(404, "Room not found");
    await audit({ action: "room.updated", actorId: g.user.id, targetType: "room", targetId: id, details: { code: r.code, active: r.isActive }, ip: clientIp(req) });
    return json({ ok: true });
  } catch (err) {
    if (pgCode(err) === PG.UNIQUE_VIOLATION) return fail(409, `Room code ${r.code} already exists`, { fields: { code: "Already used" } });
    throw err;
  }
});
