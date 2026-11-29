import type { NextRequest } from "next/server";
import { apiUser } from "@/lib/auth";
import { createBooking } from "@/lib/bookings";
import { audit, rateLimit } from "@/lib/security";
import { clientIp, fail, json, readBody, safe } from "@/lib/http";
import { bookingSchema } from "@/lib/validation";

export const POST = safe(async (req: NextRequest) => {
  const g = await apiUser();
  if (g.response) return g.response;

  const limit = await rateLimit(`booking:${g.user.id}`, 30, 3600);
  if (!limit.ok) return fail(429, "You're sending booking requests too quickly. Please wait a bit.");

  const body = await readBody(req, bookingSchema);
  if (body.response) return body.response;

  const result = await createBooking({ ...body.data, userId: g.user.id });
  if (!result.ok) {
    if (result.status === 409) {
      await audit({
        action: "booking.conflict_blocked",
        actorId: g.user.id,
        targetType: "room",
        targetId: body.data.roomId,
        details: { date: body.data.date, start: body.data.start, end: body.data.end },
        ip: clientIp(req),
      });
    }
    const { status, ok: _ok, ...rest } = result;
    return json({ ok: false, ...rest }, status);
  }

  await audit({
    action: "booking.created",
    actorId: g.user.id,
    targetType: "booking",
    targetId: result.id,
    details: { roomId: body.data.roomId, date: body.data.date, start: body.data.start, end: body.data.end },
    ip: clientIp(req),
  });
  return json({ ok: true, id: result.id }, 201);
});
