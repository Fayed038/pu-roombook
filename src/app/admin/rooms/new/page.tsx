import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { RoomForm } from "@/components/client/RoomForm";

export const metadata: Metadata = { title: "Add room" };

export default async function NewRoomPage() {
  await requireAdmin("/admin/rooms/new");
  const buildings = (await sql<{ building: string }[]>`select distinct building from rooms order by 1`).map((r) => r.building);
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 grid gap-6">
      <h1 className="text-5xl">Add a room</h1>
      <RoomForm buildings={buildings} />
    </div>
  );
}
