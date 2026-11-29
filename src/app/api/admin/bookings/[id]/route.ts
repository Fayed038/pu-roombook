import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { apiAdmin } from "@/lib/auth";
import { notify } from "@/lib/bookings";
import { audit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe } from "@/lib/http";
import { decisionSchema, uuidSchema } from "@/lib/validation";
import { fmtDate, fmtRange } from "@/lib/time";

/** Approve or reject a pending booking. Admin only. */
export const PATCH = safe(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const g = await apiAdmin(req);
  if (g.response) return g.response;
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return fail(404, "Booking not found");

  const body = await readBody(req, decisionSchema);
  if (body.response) return body.response;
  const { action, note } = body.data;
  const status = action === "approve" ? "approved" : "rejected";

  // Only a still-pending booking can be decided — two admins clicking at once
  // can't both win, and a cancelled booking can't be resurrected.
  const rows = await sql<{ id: string; user_id: string; title: string; start_time: Date; end_time: Date; room: string }[]>`
    update bookings b set status = ${status}, admin_note = ${note ?? null}, reviewed_by = ${g.user.id}, reviewed_at = now()
    from rooms r
    where b.id = ${id} and b.status = 'pending' and r.id = b.room_id
    returning b.id, b.user_id, b.title, b.start_time, b.end_time, r.name as room`;
  const b = rows[0];
  if (!b) return fail(409, "This request was already handled or no longer exists");

  await notify(
    b.user_id,
    `${status === "approved" ? "✅ Approved" : "❌ Rejected"}: "${b.title}" in ${b.room} on ${fmtDate(b.start_time)}, ${fmtRange(b.start_time, b.end_time)}${note ? ` — ${note}` : ""}`,
    "/bookings",
  );
  await audit({
    action: status === "approved" ? "booking.approved" : "booking.rejected",
    actorId: g.user.id,
    targetType: "booking",
    targetId: id,
    details: { note: note ?? null },
    ip: clientIp(req),
  });
  return json({ ok: true, status });
});
