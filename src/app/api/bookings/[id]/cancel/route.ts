import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { apiUser } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, fail, isSameOrigin, json, safe } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

export const POST = safe(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  if (!isSameOrigin(req)) return fail(403, "Cross-site request blocked");
  const g = await apiUser();
  if (g.response) return g.response;
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return fail(404, "Booking not found");

  // Ownership is enforced in the WHERE clause: a user can only ever touch their
  // own rows (prevents IDOR — guessing someone else's booking id does nothing).
  const rows = await sql<{ id: string; status: string; start_time: Date }[]>`
    select id, status, start_time from bookings where id = ${id} and user_id = ${g.user.id}`;
  const b = rows[0];
  if (!b) return fail(404, "Booking not found");
  if (b.status !== "pending" && b.status !== "approved") return fail(409, `This booking is already ${b.status}`);
  if (b.start_time.getTime() <= Date.now()) return fail(409, "This booking has already started and can't be cancelled");

  await sql`update bookings set status = 'cancelled', cancelled_at = now() where id = ${id} and user_id = ${g.user.id}`;
  await audit({ action: "booking.cancelled", actorId: g.user.id, targetType: "booking", targetId: id, details: { previous: b.status }, ip: clientIp(req) });
  return json({ ok: true });
});
