import type { NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { apiAdmin } from "@/lib/auth";
import { audit } from "@/lib/security";
import { clientIp, safe } from "@/lib/http";
import { BOOKING_STATUSES } from "@/lib/constants";
import { dhakaDate, dhakaTime } from "@/lib/time";

/**
 * CSV export of bookings for the facilities office.
 * Cells beginning with = + - @ are prefixed with ' so Excel never executes
 * them as formulas (protects against CSV/formula injection).
 */
function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export const GET = safe(async (req: NextRequest) => {
  const g = await apiAdmin(req);
  if (g.response) return g.response;
  const status = req.nextUrl.searchParams.get("status");
  const validStatus = status && (BOOKING_STATUSES as readonly string[]).includes(status) ? status : null;

  const rows = await sql<
    { id: string; room: string; code: string; title: string; name: string; email: string; club_name: string | null; attendees: number; start_time: Date; end_time: Date; status: string; admin_note: string | null; created_at: Date }[]
  >`
    select b.id, r.name as room, r.code, b.title, u.name, u.email, u.club_name, b.attendees, b.start_time, b.end_time,
           b.status, b.admin_note, b.created_at
    from bookings b join rooms r on r.id = b.room_id join users u on u.id = b.user_id
    ${validStatus ? sql`where b.status = ${validStatus}` : sql``}
    order by b.start_time desc limit 5000`;

  const header = ["Booking ID", "Room code", "Room", "Title", "Requested by", "Email", "Club", "Attendees", "Date", "Start", "End", "Status", "Admin note", "Requested at"];
  const lines = [header.map(cell).join(",")];
  for (const b of rows) {
    lines.push(
      [b.id, b.code, b.room, b.title, b.name, b.email, b.club_name, b.attendees, dhakaDate(b.start_time), dhakaTime(b.start_time), dhakaTime(b.end_time), b.status, b.admin_note, b.created_at.toISOString()]
        .map(cell)
        .join(","),
    );
  }
  await audit({ action: "export.csv", actorId: g.user.id, details: { rows: rows.length, status: validStatus }, ip: clientIp(req) });
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bookings-${dhakaDate(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
