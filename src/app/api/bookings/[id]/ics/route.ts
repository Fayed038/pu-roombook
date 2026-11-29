import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { fail, safe } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\r?\n/g, "\\n");

/** Download a booking as a calendar event (Google Calendar, Outlook, Apple). */
export const GET = safe(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const user = await getCurrentUser();
  if (!user) return fail(401, "Please log in first");
  const { id } = await ctx.params;
  if (!uuidSchema.safeParse(id).success) return fail(404, "Booking not found");

  const rows = await sql<{ id: string; title: string; start_time: Date; end_time: Date; status: string; room: string; building: string; user_id: string }[]>`
    select b.id, b.title, b.start_time, b.end_time, b.status, r.name as room, r.building, b.user_id
    from bookings b join rooms r on r.id = b.room_id where b.id = ${id}`;
  const b = rows[0];
  if (!b || (b.user_id !== user.id && user.role !== "admin")) return fail(404, "Booking not found");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PU RoomBook//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${b.id}@pu-roombook`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(b.start_time)}`,
    `DTEND:${icsDate(b.end_time)}`,
    `SUMMARY:${esc(b.title)}`,
    `LOCATION:${esc(`${b.room}, ${b.building}`)}`,
    `STATUS:${b.status === "approved" ? "CONFIRMED" : "TENTATIVE"}`,
    `DESCRIPTION:${esc(`Room booking (${b.status}) via PU RoomBook`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="booking-${b.id.slice(0, 8)}.ics"`,
      "Cache-Control": "no-store",
    },
  });
});
