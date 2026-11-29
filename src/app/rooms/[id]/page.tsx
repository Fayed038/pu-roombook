import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Printer, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { daySlots, getRoom } from "@/lib/bookings";
import { FACILITY_LABEL, POLICY, ROOM_TYPE_LABEL } from "@/lib/constants";
import { addDays, isValidDateString, todayDhaka } from "@/lib/time";
import { defaultBookingDate, nowMinutesIf, str, toTimeline } from "@/lib/view";
import { baseUrl } from "@/lib/url";
import { uuidSchema } from "@/lib/validation";
import { BookingForm } from "@/components/client/BookingForm";
import { TimelineLegend } from "@/components/DayTimeline";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const room = uuidSchema.safeParse(id).success ? await getRoom(id) : null;
  return { title: room ? `${room.code} ${room.name}` : "Room" };
}

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const room = await getRoom(id);
  if (!room || !room.is_active) notFound();

  const sp = await searchParams;
  const today = todayDhaka();
  const maxDate = addDays(today, POLICY.maxDaysAhead);
  const d = str(sp.date);
  const date = d && isValidDateString(d) && d >= today && d <= maxDate ? d : defaultBookingDate();
  const [user, slots] = await Promise.all([getCurrentUser(), daySlots([room.id], date)]);
  const roomUrl = `${await baseUrl()}/rooms/${room.id}`;
  const qr = await QRCode.toDataURL(roomUrl, { margin: 1, width: 240, color: { dark: "#13336b", light: "#ffffff" } });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link href={`/rooms?date=${date}`} className="text-sm text-muted underline underline-offset-2">
        All rooms
      </Link>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <span className="placard text-4xl px-3 py-1">{room.code}</span>
        <div>
          <h1 className="text-5xl">{room.name}</h1>
          <p className="text-muted">
            {ROOM_TYPE_LABEL[room.type]} in {room.building}, floor {room.floor}
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_18rem] gap-6 items-start">
        <div className="grid gap-3">
          <TimelineLegend />
          <BookingForm
            roomId={room.id}
            roomName={room.name}
            capacity={room.capacity}
            date={date}
            today={today}
            tomorrow={addDays(today, 1)}
            maxDate={maxDate}
            slots={toTimeline(slots.get(room.id), date)}
            initialStart={str(sp.start)}
            initialEnd={str(sp.end)}
            nowMinutes={nowMinutesIf(date)}
            loggedIn={!!user}
          />
        </div>

        <aside className="grid gap-4">
          <section className="panel p-4 grid gap-3" aria-labelledby="about-h">
            <h2 id="about-h" className="text-2xl">
              About this room
            </h2>
            <p className="flex items-center gap-2 font-bold tnum">
              <Users className="size-4" aria-hidden /> Seats {room.capacity}
            </p>
            {room.description && <p className="text-sm">{room.description}</p>}
            {room.facilities.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {room.facilities.map((f) => (
                  <li key={f} className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-bold">
                    {FACILITY_LABEL[f as keyof typeof FACILITY_LABEL] ?? f}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="panel p-4 grid gap-2 justify-items-center text-center" aria-labelledby="qr-h">
            <h2 id="qr-h" className="text-2xl">
              Door QR code
            </h2>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`QR code linking to ${room.name}`} width={160} height={160} />
            <p className="text-sm text-muted">Stick it on the door so anyone can scan, see today&apos;s schedule and book.</p>
            <Link href={`/rooms/${room.id}/sign`} className="btn btn-ghost btn-sm" target="_blank">
              <Printer className="size-4" aria-hidden /> Print door sign
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
