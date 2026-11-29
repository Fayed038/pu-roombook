import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { getRoom } from "@/lib/bookings";
import { APP_NAME, ROOM_TYPE_LABEL } from "@/lib/constants";
import { baseUrl } from "@/lib/url";
import { uuidSchema } from "@/lib/validation";
import { PrintButton } from "@/components/client/PrintButton";

export const metadata: Metadata = { title: "Door sign" };

/** A printable A4 door sign with a QR code — how the system reaches every room on campus. */
export default async function SignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const room = await getRoom(id);
  if (!room) notFound();
  const url = `${await baseUrl()}/rooms/${room.id}`;
  const qr = await QRCode.toDataURL(url, { margin: 1, width: 600, color: { dark: "#13336b", light: "#ffffff" } });

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="no-print mb-4 flex justify-between items-center">
        <p className="text-muted text-sm">Print on A4. Laminate and stick at eye level next to the door.</p>
        <PrintButton />
      </div>
      <article className="bg-card border-2 border-ink rounded-xl p-10 grid justify-items-center gap-6 text-center print:border-0">
        <span className="placard text-8xl px-6 py-2">{room.code}</span>
        <div>
          <h1 className="text-6xl">{room.name}</h1>
          <p className="text-xl text-muted mt-2">
            {ROOM_TYPE_LABEL[room.type]}, {room.building}, floor {room.floor}. Seats {room.capacity}.
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="" width={300} height={300} />
        <p className="text-2xl font-bold">Scan to see today&apos;s schedule and book this room</p>
        <p className="text-muted break-all">{url}</p>
        <p className="font-display text-xl">{APP_NAME}</p>
      </article>
    </div>
  );
}
