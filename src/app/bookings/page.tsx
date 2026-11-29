import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, CalendarX2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { fmtDate, fmtRange, relativeTime } from "@/lib/time";
import { StatusBadge } from "@/components/StatusBadge";
import { ActionButton } from "@/components/client/ActionButton";

export const metadata: Metadata = { title: "My bookings" };

type Row = {
  id: string;
  title: string;
  status: string;
  start_time: Date;
  end_time: Date;
  attendees: number;
  admin_note: string | null;
  room_id: string;
  code: string;
  room: string;
  building: string;
};

export default async function MyBookingsPage() {
  const user = await requireUser("/bookings");
  const [rows, notes] = await Promise.all([
    sql<Row[]>`
      select b.id, b.title, b.status, b.start_time, b.end_time, b.attendees, b.admin_note,
             r.id as room_id, r.code, r.name as room, r.building
      from bookings b join rooms r on r.id = b.room_id
      where b.user_id = ${user.id}
      order by b.start_time desc limit 200`,
    sql<{ id: string; message: string; link: string | null; is_read: boolean; created_at: Date }[]>`
      select id, message, link, is_read, created_at from notifications
      where user_id = ${user.id} order by created_at desc limit 8`,
  ]);
  const now = Date.now();
  const upcoming = rows.filter((b) => (b.status === "pending" || b.status === "approved") && b.end_time.getTime() > now).reverse();
  const history = rows.filter((b) => !upcoming.includes(b));
  const unread = notes.filter((n) => !n.is_read).length;

  const Item = ({ b, active }: { b: Row; active: boolean }) => {
    const started = b.start_time.getTime() <= now;
    return (
      <li className="panel p-4 grid sm:grid-cols-[auto_1fr_auto] gap-x-4 gap-y-3 items-start">
        <Link href={`/rooms/${b.room_id}`} className="placard text-lg justify-self-start">
          {b.code}
        </Link>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl">{b.title}</h3>
            <StatusBadge status={b.status} />
          </div>
          <p className="text-sm tnum">
            <strong>{fmtDate(b.start_time)}</strong>, {fmtRange(b.start_time, b.end_time)}
          </p>
          <p className="text-sm text-muted">
            {b.room}, {b.building}. {b.attendees} people.
          </p>
          {b.admin_note && (
            <p className={`mt-1.5 text-sm rounded-md px-2.5 py-1.5 ${b.status === "rejected" ? "bg-stop-soft" : "bg-paper"}`}>
              <strong>Facilities Office:</strong> {b.admin_note}
            </p>
          )}
        </div>
        {active && (
          <div className="flex flex-wrap sm:flex-col gap-2 sm:items-end">
            <a href={`/api/bookings/${b.id}/ics`} className="btn btn-ghost btn-sm" download>
              <CalendarPlus className="size-4" aria-hidden /> Add to calendar
            </a>
            {!started && (
              <ActionButton url={`/api/bookings/${b.id}/cancel`} confirm="Cancel this booking?" className="btn btn-danger btn-sm" doneMessage="Cancelled">
                <CalendarX2 className="size-4" aria-hidden /> Cancel
              </ActionButton>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 grid gap-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-5xl">My bookings</h1>
          <p className="text-muted mt-1">Requests hold the room while they wait for approval. Cancel any time before they start.</p>
        </div>
        <Link href="/rooms" className="btn btn-primary">
          Book a room
        </Link>
      </div>

      {notes.length > 0 && (
        <section id="updates" aria-labelledby="upd-h" className="grid gap-3 scroll-mt-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="upd-h" className="text-3xl">
              Updates {unread > 0 && <span className="text-base font-sans font-bold bg-signal rounded-full px-2 py-0.5 align-middle tnum">{unread} new</span>}
            </h2>
            {unread > 0 && (
              <ActionButton url="/api/notifications/read" className="text-sm underline underline-offset-2 text-muted">
                Mark all as read
              </ActionButton>
            )}
          </div>
          <ul className="panel divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className={`px-4 py-3 flex gap-3 items-start ${n.is_read ? "" : "bg-signal-soft/60"}`}>
                <span aria-hidden className={`mt-2 size-2 rounded-full shrink-0 ${n.is_read ? "bg-line" : "bg-signal"}`} />
                <p className="flex-1 text-sm">{n.message}</p>
                <span className="text-xs text-muted whitespace-nowrap">{relativeTime(n.created_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="up-h" className="grid gap-3">
        <h2 id="up-h" className="text-3xl">
          Upcoming <span className="text-muted tnum">({upcoming.length})</span>
        </h2>
        {upcoming.length === 0 ? (
          <div className="panel p-8 text-center grid gap-3 justify-items-center">
            <p>Nothing booked yet. Find a free room and send your first request.</p>
            <Link href="/rooms" className="btn btn-primary">
              Find a room
            </Link>
          </div>
        ) : (
          <ul className="grid gap-3">
            {upcoming.map((b) => (
              <Item key={b.id} b={b} active />
            ))}
          </ul>
        )}
      </section>

      {history.length > 0 && (
        <section aria-labelledby="hist-h" className="grid gap-3">
          <h2 id="hist-h" className="text-3xl">
            Past and closed
          </h2>
          <ul className="grid gap-3">
            {history.map((b) => (
              <Item key={b.id} b={b} active={false} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
