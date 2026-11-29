import type { NextRequest } from "next/server";
import { daySlots, freeGaps, getRoom } from "@/lib/bookings";
import { fail, json, safe } from "@/lib/http";
import { dhakaTime, isValidDateString, todayDhaka } from "@/lib/time";
import { uuidSchema } from "@/lib/validation";

/** Public, read-only: which times are taken for a room on a date. No personal data. */
export const GET = safe(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return fail(404, "Room not found");
  const date = req.nextUrl.searchParams.get("date") ?? todayDhaka();
  if (!isValidDateString(date)) return fail(422, "Invalid date");
  const room = await getRoom(id);
  if (!room || !room.is_active) return fail(404, "Room not found");
  const slots = (await daySlots([id], date)).get(id) ?? [];
  return json({
    ok: true,
    date,
    busy: slots.map((s) => ({ start: dhakaTime(s.start_time), end: dhakaTime(s.end_time), status: s.status })),
    free: freeGaps(slots, date),
  });
});
