import type { NextRequest } from "next/server";
import { sql, pgCode, PG } from "@/lib/db";
import { apiAdmin } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe } from "@/lib/http";
import { roomSchema } from "@/lib/validation";

export const POST = safe(async (req: NextRequest) => {
  const g = await apiAdmin(req);
  if (g.response) return g.response;
  const body = await readBody(req, roomSchema);
  if (body.response) return body.response;
  const r = body.data;
  try {
    const [row] = await sql<{ id: string }[]>`
      insert into rooms (code, name, building, floor, type, capacity, facilities, description, is_active)
      values (${r.code}, ${r.name}, ${r.building}, ${r.floor}, ${r.type}, ${r.capacity}, ${r.facilities}, ${r.description ?? null}, ${r.isActive})
      returning id`;
    await audit({ action: "room.created", actorId: g.user.id, targetType: "room", targetId: row.id, details: { code: r.code }, ip: clientIp(req) });
    return json({ ok: true, id: row.id }, 201);
  } catch (err) {
    if (pgCode(err) === PG.UNIQUE_VIOLATION) return fail(409, `Room code ${r.code} already exists`, { fields: { code: "Already used" } });
    throw err;
  }
});
