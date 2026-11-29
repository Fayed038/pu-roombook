import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ROOM_TYPE_LABEL, type RoomType } from "@/lib/constants";

export const metadata: Metadata = { title: "Rooms" };

export default async function AdminRoomsPage() {
  await requireAdmin("/admin/rooms");
  const rooms = await sql<{ id: string; code: string; name: string; building: string; floor: number; type: RoomType; capacity: number; is_active: boolean; upcoming: number }[]>`
    select r.id, r.code, r.name, r.building, r.floor, r.type, r.capacity, r.is_active,
      (select count(*)::int from bookings b where b.room_id = r.id and b.status in ('pending','approved') and b.end_time > now()) as upcoming
    from rooms r order by r.is_active desc, r.building, r.code`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl">Rooms</h1>
          <p className="text-muted mt-1">
            {rooms.filter((r) => r.is_active).length} open for booking, {rooms.filter((r) => !r.is_active).length} closed.
          </p>
        </div>
        <Link href="/admin/rooms/new" className="btn btn-primary">
          <Plus className="size-4" aria-hidden /> Add room
        </Link>
      </div>
      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Rooms</caption>
          <thead className="text-left text-muted border-b border-line">
            <tr>
              <th className="px-4 py-3 font-bold">Code</th>
              <th className="px-4 py-3 font-bold">Name</th>
              <th className="px-4 py-3 font-bold">Type</th>
              <th className="px-4 py-3 font-bold">Location</th>
              <th className="px-4 py-3 font-bold text-right">Seats</th>
              <th className="px-4 py-3 font-bold text-right">Upcoming</th>
              <th className="px-4 py-3 font-bold">Status</th>
              <th className="px-4 py-3">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rooms.map((r) => (
              <tr key={r.id} className={r.is_active ? "" : "text-muted"}>
                <td className="px-4 py-3">
                  <span className="placard">{r.code}</span>
                </td>
                <td className="px-4 py-3 font-bold">{r.name}</td>
                <td className="px-4 py-3">{ROOM_TYPE_LABEL[r.type]}</td>
                <td className="px-4 py-3">
                  {r.building}, floor {r.floor}
                </td>
                <td className="px-4 py-3 text-right tnum">{r.capacity}</td>
                <td className="px-4 py-3 text-right tnum">{r.upcoming}</td>
                <td className="px-4 py-3">{r.is_active ? <span className="text-free font-bold">Open</span> : "Closed"}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <Link href={`/admin/rooms/${r.id}`} className="btn btn-ghost btn-sm">
                    Edit
                  </Link>{" "}
                  <Link href={`/rooms/${r.id}/sign`} className="btn btn-ghost btn-sm" target="_blank">
                    Door sign
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
