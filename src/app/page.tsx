import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { daySlots, searchRooms } from "@/lib/bookings";
import { ROOM_TYPE_LABEL, prettyTime, toMinutes } from "@/lib/constants";
import { todayDhaka } from "@/lib/time";
import { nowMinutesIf, toTimeline } from "@/lib/view";
import { DayTimeline } from "@/components/DayTimeline";

export default async function Home() {
  const date = todayDhaka();
  const [user, rooms] = await Promise.all([getCurrentUser(), searchRooms({ date })]);
  const slots = await daySlots(rooms.map((r) => r.id), date);
  const now = nowMinutesIf(date) ?? 0;

  const status = rooms.map((r) => {
    const tl = toTimeline(slots.get(r.id), date);
    const busy = tl.find((s) => toMinutes(s.start) <= now && (toMinutes(s.end) || 1440) > now);
    const next = tl.find((s) => toMinutes(s.start) > now);
    return { room: r, tl, busy, next };
  });
  const free = status.filter((s) => !s.busy);
  const showcase = [...free.slice(0, 3), ...status.filter((s) => s.busy).slice(0, 1)].slice(0, 4);

  return (
    <>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-20 grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div>
            <h1 className="text-6xl sm:text-7xl leading-[0.95]">
              Find a free room.
              <br />
              Book it in a minute.
            </h1>
            <p className="mt-5 text-lg text-white/80 max-w-lg">
              Every classroom, lab and seminar room at Presidency University, with live availability. Students, clubs and faculty request; the Facilities Office approves. No paper forms, no
              double bookings.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/rooms" className="btn btn-brand min-h-12 px-6 text-base">
                Find a room
              </Link>
              {!user && (
                <Link href="/register" className="btn border-[1.5px] border-white/40 hover:border-white min-h-12 px-6 text-base">
                  Create an account
                </Link>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-card text-ink p-5 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.5)]" aria-labelledby="now-h">
            <div className="flex items-baseline justify-between gap-3 mb-4">
              <h2 id="now-h" className="text-3xl">
                Right now
              </h2>
              <p className="text-sm">
                <strong className="font-display text-3xl tnum text-free">{free.length}</strong>
                <span className="text-muted"> of {rooms.length} rooms free</span>
              </p>
            </div>
            <ul className="grid gap-4">
              {showcase.map(({ room, tl, busy, next }) => (
                <li key={room.id} className="grid gap-1.5">
                  <div className="flex items-center gap-2.5 text-sm">
                    <span className="placard">{room.code}</span>
                    <Link href={`/rooms/${room.id}`} className="font-bold hover:underline flex-1 truncate">
                      {room.name}
                    </Link>
                    {busy ? (
                      <span className="text-muted tnum">in use until {prettyTime(busy.end)}</span>
                    ) : (
                      <span className="text-free font-bold tnum">{next ? `free until ${prettyTime(next.start)}` : "free all day"}</span>
                    )}
                  </div>
                  <DayTimeline label={`${room.name} today`} slots={tl} nowMinutes={now} size="sm" />
                </li>
              ))}
            </ul>
            <Link href="/board" className="mt-4 inline-block text-sm font-bold underline underline-offset-2">
              See every room today
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16" aria-labelledby="how-h">
        <h2 id="how-h" className="text-5xl mb-8">
          How a booking works
        </h2>
        <ol className="grid md:grid-cols-3 gap-6">
          {[
            ["Pick a time", "Filter by date, time, seats, building or equipment. Taken slots show on each room's timeline, so you only see real options."],
            ["Send a request", "Say what it's for and how many people. The slot is held for you straight away, so nobody else can grab it while it's reviewed."],
            ["Get approved", "The Facilities Office approves or rejects with a reason. You get an update, and can add the booking to your calendar or cancel it."],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-4 border-ink-soft pt-4">
              <span className="font-display text-6xl font-bold text-brand leading-none tnum" aria-hidden>
                {i + 1}
              </span>
              <h3 className="text-3xl mt-2">{t}</h3>
              <p className="mt-2 text-muted">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-y border-line bg-card" aria-labelledby="staff-h">
        <div className="mx-auto max-w-6xl px-4 py-14 grid md:grid-cols-2 gap-10">
          <div>
            <h2 id="staff-h" className="text-4xl">
              For the Facilities Office
            </h2>
            <p className="mt-3 text-muted">
              One queue of requests with the room&apos;s whole day beside each one. Approve in a click, reject with a reason, export everything to Excel, and add or close rooms without
              calling IT.
            </p>
          </div>
          <ul className="grid gap-3 text-[0.97rem]">
            <li>
              <strong>Printable door signs</strong> with a QR code for every room, so anyone standing at the door can see its schedule and book.
            </li>
            <li>
              <strong>A lobby display board</strong> showing which rooms are free right now, refreshed every minute.
            </li>
            <li>
              <strong>A security centre</strong> with failed logins, blocked access attempts and a tamper-proof audit trail.
            </li>
            <li>
              <strong>Rules the university controls</strong>: opening hours, maximum length, how far ahead, and university-email-only sign-up.
            </li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-14">
        <p className="text-muted">
          Room types:{" "}
          {Object.values(ROOM_TYPE_LABEL)
            .map((l) => l.toLowerCase())
            .join(", ")}
          . {rooms.length} rooms across {new Set(rooms.map((r) => r.building)).size} buildings.
        </p>
      </section>
    </>
  );
}
