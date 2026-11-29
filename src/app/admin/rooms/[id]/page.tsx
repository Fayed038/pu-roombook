import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getRoom } from "@/lib/bookings";
import { uuidSchema } from "@/lib/validation";
import { RoomForm } from "@/components/client/RoomForm";

export const metadata: Metadata = { title: "Edit room" };

export default async function EditRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin(`/admin/rooms/${id}`);
  if (!uuidSchema.safeParse(id).success) notFound();
  const room = await getRoom(id);
  if (!room) notFound();
  const buildings = (await sql<{ building: string }[]>`select distinct building from rooms order by 1`).map((r) => r.building);
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 grid gap-6">
      <h1 className="text-5xl">
        Edit <span className="placard text-4xl align-middle">{room.code}</span>
      </h1>
      <RoomForm
        buildings={buildings}
        initial={{
          id: room.id,
          code: room.code,
          name: room.name,
          building: room.building,
          floor: room.floor,
          type: room.type,
          capacity: room.capacity,
          facilities: room.facilities,
          description: room.description ?? "",
          isActive: room.is_active,
        }}
      />
    </div>
  );
}
