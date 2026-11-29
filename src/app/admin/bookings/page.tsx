import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { BOOKING_STATUSES } from "@/lib/constants";
import { fmtDate, fmtRange } from "@/lib/time";
import { str } from "@/lib/view";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata: Metadata = { title: "All bookings" };

export default async function AllBookingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin("/admin/bookings");
  const sp = await searchParams;
  const status = (BOOKING_STATUSES as readonly string[]).includes(str(sp.status) ?? "") ? str(sp.status)! : null;
  const when = str(sp.when) === "past" ? "past" : str(sp.when) === "all" ? "all" : "upcoming";
  const q = str(sp.q)?.trim().slice(0, 60);
  const like = q ? `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;

  const rows = await sql<
    { id: string; title: string; status: string; start_time: Date; end_time: Date; attendees: number; code: string; room: string; room_id: string; name: string; club_name: string | null; email: string; admin_note: string | null }[]
  >`
    select b.id, b.title, b.status, b.start_time, b.end_time, b.attendees, b.admin_note,
           r.code, r.name as room, r.id as room_id, u.name, u.club_name, u.email
    from bookings b join rooms r on r.id = b.room_id join users u on u.id = b.user_id
    where true
      ${status ? sql`and b.status = ${status}` : sql``}
      ${when === "upcoming" ? sql`and b.end_time > now()` : when === "past" ? sql`and b.end_time <= now()` : sql``}
      ${like ? sql`and (b.title ilike ${like} or r.code ilike ${like} or r.name ilike ${like} or u.name ilike ${like} or u.email ilike ${like} or u.club_name ilike ${like})` : sql``}
    order by b.start_time ${when === "upcoming" ? sql`asc` : sql`desc`}
    limit 300`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin" className="text-sm text-muted underline underline-offset-2">
            Requests
          </Link>
          <h1 className="text-5xl mt-1">All bookings</h1>
        </div>
        <a href={`/api/admin/export${status ? `?status=${status}` : ""}`} className="btn btn-ghost" download>
          Export CSV
        </a>
      </div>

      <form method="get" className="panel p-4 flex flex-wrap gap-3 items-end">
        <label className="field flex-1 min-w-48">
          <span>Search</span>
          <input className="input" name="q" defaultValue={q} placeholder="Title, room, person or club" maxLength={60} />
        </label>
        <label className="field">
          <span>Status</span>
          <select className="input" name="status" defaultValue={status ?? ""}>
            <option value="">Any</option>
            {BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>When</span>
          <select className="input" name="when" defaultValue={when}>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
            <option value="all">All time</option>
          </select>
        </label>
        <button className="btn btn-primary">Filter</button>
      </form>

      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Bookings</caption>
          <thead className="text-left text-muted border-b border-line">
            <tr>
              <th className="px-4 py-3 font-bold">When</th>
              <th className="px-4 py-3 font-bold">Room</th>
              <th className="px-4 py-3 font-bold">Title</th>
              <th className="px-4 py-3 font-bold">Requested by</th>
              <th className="px-4 py-3 font-bold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((b) => (
              <tr key={b.id} className="align-top">
                <td className="px-4 py-3 tnum whitespace-nowrap">
                  <strong>{fmtDate(b.start_time)}</strong>
                  <br />
                  {fmtRange(b.start_time, b.end_time)}
                </td>
                <td className="px-4 py-3">
                  <Link href={`/rooms/${b.room_id}`} className="font-bold hover:underline">
                    {b.code}
                  </Link>
                  <br />
                  <span className="text-muted">{b.room}</span>
                </td>
                <td className="px-4 py-3">
                  {b.title}
                  <span className="text-muted tnum"> ({b.attendees})</span>
                  {b.admin_note && <p className="text-xs text-muted mt-1">Note: {b.admin_note}</p>}
                </td>
                <td className="px-4 py-3">
                  {b.club_name ?? b.name}
                  <br />
                  <span className="text-muted break-all">{b.email}</span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={b.status} />
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No bookings match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
